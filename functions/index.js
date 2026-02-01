const { onCall, HttpsError } = require("firebase-functions/v2/https");
const functions = require("firebase-functions/v1");
const { GoogleGenAI } = require("@google/genai");
const admin = require('firebase-admin');

// Initialize Firebase Admin
if (!admin.apps.length) {
    admin.initializeApp();
}

const db = admin.firestore();

// Note: For production, use defineString or Secret Manager for keys.
// For local dev/protoptyping, ensure GEMINI_API_KEY is available in the environment.

exports.generateImage = onCall({ cors: true, timeoutSeconds: 60 }, async (request) => {
    console.log("Generate Image Function Triggered");

    if (!request.auth) {
        console.error("Unauthenticated request");
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    const { image, prompt, mimeType = "image/png" } = request.data;

    if (!image || !prompt) {
        throw new HttpsError('invalid-argument', 'Missing image or prompt argument.');
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        throw new HttpsError('failed-precondition', 'Server misconfiguration: API Key missing.');
    }

    const COST_PER_GENERATION = 5;
    const userId = request.auth.uid;
    const userRef = db.collection('users').doc(userId);

    // 1. Check balance and deduct credits atomically
    try {
        await db.runTransaction(async (transaction) => {
            const userDoc = await transaction.get(userRef);
            if (!userDoc.exists) {
                throw new HttpsError('not-found', 'User profile not found.');
            }

            const currentCredits = userDoc.data().credits || 0;
            if (currentCredits < COST_PER_GENERATION) {
                throw new HttpsError('resource-exhausted', `Insufficient credits. You need ${COST_PER_GENERATION} credits but have ${currentCredits}.`);
            }

            // Deduct credits
            transaction.update(userRef, {
                credits: currentCredits - COST_PER_GENERATION,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });

            // Log transaction
            const transactionRef = db.collection('transactions').doc();
            transaction.set(transactionRef, {
                userId: userId,
                type: 'usage',
                amount: COST_PER_GENERATION,
                description: 'AI Image Generation',
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
        });
    } catch (error) {
        console.error("Credit deduction failed:", error);
        if (error.code === 'resource-exhausted') {
            throw error; // Re-throw insufficient credits error to client
        }
        throw new HttpsError('internal', 'Failed to process credit deduction', error.message);
    }

    try {
        const ai = new GoogleGenAI({ apiKey });

        const config = {
            responseModalities: ["IMAGE"],
        };

        const model = "gemini-2.5-flash-image";
        const cleanBase64 = image.replace(/^data:image\/\w+;base64,/, "");

        console.log("Calling Gemini API (Steam Mode)...");

        const contents = [
            {
                role: "user",
                parts: [
                    {
                        text: `Edit this image. ${prompt}
Maintain the exact original style, dimensions, and details for all unchanged areas. The output must be seamless and pixel-perfect.` },
                    {
                        inlineData: {
                            mimeType: mimeType,
                            data: cleanBase64,
                        },
                    },
                ],
            },
        ];

        const response = await ai.models.generateContentStream({
            model,
            config,
            contents,
        });

        let generatedImage = null;
        let mimeTypeVal = null;

        for await (const chunk of response) {
            if (chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData) {
                const inlineData = chunk.candidates[0].content.parts[0].inlineData;
                generatedImage = inlineData.data;
                mimeTypeVal = inlineData.mimeType;
                break; // We only need the first image found
            }
        }

        if (generatedImage) {
            console.log("Image generated successfully");
            return {
                success: true,
                image: generatedImage,
                mimeType: mimeTypeVal,
                creditsDeducted: COST_PER_GENERATION
            };
        } else {
            console.warn("No image data found in stream.");
            // Refund credits if generation yielded no image
            await refundCredits(userId, COST_PER_GENERATION, "Refund: No image generated");
            return { success: false, error: "No image generated from stream" };
        }

    } catch (error) {
        console.error("Gemini Generation Error:", error);
        // Refund credits on failure
        await refundCredits(userId, COST_PER_GENERATION, "Refund: Generation failed");
        throw new HttpsError('internal', 'Failed to generate image', error.message);
    }
});

// Helper function to refund credits
async function refundCredits(userId, amount, reason) {
    try {
        await db.runTransaction(async (transaction) => {
            const userRef = db.collection('users').doc(userId);
            const userDoc = await transaction.get(userRef);
            if (!userDoc.exists) return;

            const currentCredits = userDoc.data().credits || 0;

            transaction.update(userRef, {
                credits: currentCredits + amount,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });

            const transactionRef = db.collection('transactions').doc();
            transaction.set(transactionRef, {
                userId: userId,
                type: 'refund',
                amount: amount,
                description: reason,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
        });
        console.log(`Refunded ${amount} credits to ${userId}: ${reason}`);
    } catch (error) {
        console.error("Failed to refund credits:", error);
        // Critical error logging here (alert admin in real app)
    }
}

// Admin function to add credits to any user account
exports.addCreditsToUser = onCall({ cors: true }, async (request) => {
    console.log("Add Credits to User Function Triggered");

    if (!request.auth) {
        console.error("Unauthenticated request");
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    // Check if the caller is an admin
    try {
        const callerRef = db.collection('users').doc(request.auth.uid);
        const callerDoc = await callerRef.get();

        const isRoleAdmin = callerDoc.exists && callerDoc.data().role === 'admin';
        const isSuperAdmin = process.env.ADMIN_EMAIL && request.auth.token.email === process.env.ADMIN_EMAIL;

        if (!isRoleAdmin && !isSuperAdmin) {
            console.warn(`Unauthorized access attempt by ${request.auth.token.email} (${request.auth.uid})`);
            throw new HttpsError('permission-denied', 'Only admin users can perform this action.');
        }
    } catch (error) {
        console.error("Auth check error:", error);
        if (error.code === 'permission-denied') throw error;
        throw new HttpsError('internal', 'Failed to verify admin permissions');
    }

    const { userEmail, credits, reason } = request.data;

    if (!userEmail || !credits || credits < 1) {
        throw new HttpsError('invalid-argument', 'Invalid user email or credits amount');
    }

    try {
        // First, try to get the user from Firebase Auth to get their UID
        let userId;
        try {
            const userRecord = await admin.auth().getUserByEmail(userEmail);
            userId = userRecord.uid;
            console.log(`Found user in Firebase Auth: ${userId}`);
        } catch (authError) {
            // User doesn't exist in Firebase Auth yet
            console.log(`User not found in Firebase Auth: ${userEmail}`);
            throw new HttpsError('not-found', `User with email ${userEmail} has not signed up yet. They must log in at least once before credits can be added.`);
        }

        // Now check if user document exists in Firestore
        const userRef = db.collection('users').doc(userId);
        const userDoc = await userRef.get();

        if (!userDoc.exists) {
            // Create user document with the correct UID
            await userRef.set({
                email: userEmail,
                credits: 0,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });
            console.log(`Created Firestore document for user ${userEmail} with UID ${userId}`);
        }

        // Use transaction to ensure consistency
        const result = await db.runTransaction(async (transaction) => {
            const userDoc = await transaction.get(userRef);

            let currentCredits = 0;
            if (userDoc.exists) {
                currentCredits = userDoc.data().credits || 0;
            }

            const newCredits = currentCredits + credits;

            // Update user credits
            transaction.set(userRef, {
                credits: newCredits,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });

            // Create transaction record
            const transactionRef = db.collection('transactions').doc();
            transaction.set(transactionRef, {
                userId: userId,
                type: 'admin_credit_add',
                amount: credits,
                previousCredits: currentCredits,
                newCredits: newCredits,
                reason: reason || 'Admin credit addition',
                adminEmail: request.auth.token.email,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });

            return { previousCredits: currentCredits, newCredits };
        });

        console.log(`Admin ${request.auth.token.email} added ${credits} credits to user ${userEmail}`);

        return {
            success: true,
            userEmail: userEmail,
            creditsAdded: credits,
            previousCredits: result.previousCredits,
            newCredits: result.newCredits
        };

    } catch (error) {
        console.error("Add credits error:", error);
        throw new HttpsError('internal', 'Failed to add credits', error.message);
    }
});

// Get all users (admin only) - Paginated
exports.getAllUsers = onCall({ cors: true }, async (request) => {
    // console.log("Get All Users Function Triggered");

    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    // Check if the caller is an admin
    try {
        const callerRef = db.collection('users').doc(request.auth.uid);
        const callerDoc = await callerRef.get();

        const isRoleAdmin = callerDoc.exists && callerDoc.data().role === 'admin';
        const isSuperAdmin = process.env.ADMIN_EMAIL && request.auth.token.email === process.env.ADMIN_EMAIL;

        if (!isRoleAdmin && !isSuperAdmin) {
            throw new HttpsError('permission-denied', 'Only admin users can perform this action.');
        }
    } catch (error) {
        if (error.code === 'permission-denied') throw error;
        throw new HttpsError('internal', 'Failed to verify admin permissions');
    }

    const { pageSize = 10, nextPageToken } = request.data;
    const limit = Math.min(parseInt(pageSize) || 10, 100); // Cap at 100

    try {
        let query = db.collection('users')
            .orderBy('createdAt', 'desc')
            .orderBy(admin.firestore.FieldPath.documentId()) // Tie-breaker
            .limit(limit);

        if (nextPageToken) {
            try {
                const { createdAt, id } = JSON.parse(Buffer.from(nextPageToken, 'base64').toString());
                // Reconstruct Timestamp
                const timestamp = new admin.firestore.Timestamp(createdAt._seconds, createdAt._nanoseconds);
                query = query.startAfter(timestamp, id);
            } catch (e) {
                console.warn("Invalid page token:", e);
                // Fallback to start without token or throw? Let's treat as first page.
            }
        }

        const usersSnapshot = await query.get();
        const users = [];

        usersSnapshot.forEach((doc) => {
            const userData = doc.data();
            users.push({
                id: doc.id,
                email: userData.email,
                credits: userData.credits || 0,
                role: userData.role,
                createdAt: userData.createdAt?.toDate()?.toISOString(), // Send string to client
                updatedAt: userData.updatedAt?.toDate()?.toISOString()
            });
        });

        let nextToken = null;
        if (usersSnapshot.docs.length === limit) {
            const lastDoc = usersSnapshot.docs[usersSnapshot.docs.length - 1];
            const lastData = lastDoc.data();
            nextToken = Buffer.from(JSON.stringify({
                id: lastDoc.id,
                createdAt: lastData.createdAt // Use raw timestamp object/structure
            })).toString('base64');
        }

        return {
            success: true,
            users: users,
            nextPageToken: nextToken
        };

    } catch (error) {
        console.error("Get all users error:", error);
        throw new HttpsError('internal', 'Failed to get users', error.message);
    }
});



// Admin function to get transactions for a specific user - Paginated
exports.getUserTransactions = onCall({ cors: true }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    // Check if admin
    try {
        const callerRef = db.collection('users').doc(request.auth.uid);
        const callerDoc = await callerRef.get();
        const isRoleAdmin = callerDoc.exists && callerDoc.data().role === 'admin';
        const isSuperAdmin = process.env.ADMIN_EMAIL && request.auth.token.email === process.env.ADMIN_EMAIL;

        if (!isRoleAdmin && !isSuperAdmin) {
            throw new HttpsError('permission-denied', 'Only admin users can perform this action.');
        }
    } catch (error) {
        throw new HttpsError('internal', 'Failed to verify admin permissions');
    }

    const { targetUserId, pageSize = 10, nextPageToken } = request.data;
    if (!targetUserId) {
        throw new HttpsError('invalid-argument', 'Target User ID is required');
    }

    const limit = Math.min(parseInt(pageSize) || 10, 100);

    try {
        // Requires Composite Index: userId ASC, createdAt DESC
        let query = db.collection('transactions')
            .where('userId', '==', targetUserId)
            .orderBy('createdAt', 'desc')
            .limit(limit);

        if (nextPageToken) {
            try {
                const { createdAt, id } = JSON.parse(Buffer.from(nextPageToken, 'base64').toString());
                const timestamp = new admin.firestore.Timestamp(createdAt._seconds, createdAt._nanoseconds);
                query = query.startAfter(timestamp); // Using ID secondary sort might be tricky with `where`, assuming createdAt is unique enough or fine for now.
                // Or better: .orderBy('createdAt', 'desc').orderBy(admin.firestore.FieldPath.documentId())
                // But that requires another index. Let's stick to createdAt.
            } catch (e) {
                console.warn("Invalid page token:", e);
            }
        }

        const snapshot = await query.get();

        const transactions = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                amount: data.amount !== undefined ? data.amount : data.credits,
                createdAt: data.createdAt?.toDate()?.toISOString()
            };
        });

        let nextToken = null;
        if (snapshot.docs.length === limit) {
            const lastDoc = snapshot.docs[snapshot.docs.length - 1];
            const lastData = lastDoc.data();
            nextToken = Buffer.from(JSON.stringify({
                id: lastDoc.id,
                createdAt: lastData.createdAt
            })).toString('base64');
        }

        return {
            transactions,
            nextPageToken: nextToken
        };

    } catch (error) {
        console.error("Error fetching transactions:", error);
        throw new HttpsError('internal', 'Failed to fetch transactions: ' + error.message);
    }
});



// Admin function to revert a transaction
exports.revertTransaction = onCall({ cors: true }, async (request) => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }

    // Check if admin
    try {
        const callerRef = db.collection('users').doc(request.auth.uid);
        const callerDoc = await callerRef.get();
        const isRoleAdmin = callerDoc.exists && callerDoc.data().role === 'admin';
        const isSuperAdmin = process.env.ADMIN_EMAIL && request.auth.token.email === process.env.ADMIN_EMAIL;

        if (!isRoleAdmin && !isSuperAdmin) {
            throw new HttpsError('permission-denied', 'Only admin users can perform this action.');
        }
    } catch (error) {
        throw new HttpsError('internal', 'Failed to verify admin permissions');
    }

    const { transactionId } = request.data;
    if (!transactionId) {
        throw new HttpsError('invalid-argument', 'Transaction ID is required');
    }

    try {
        await db.runTransaction(async (t) => {
            const txRef = db.collection('transactions').doc(transactionId);
            const txDoc = await t.get(txRef);

            if (!txDoc.exists) {
                throw new HttpsError('not-found', 'Transaction not found');
            }

            const txData = txDoc.data();
            if (txData.reverted) {
                throw new HttpsError('failed-precondition', 'Transaction already reverted');
            }
            if (txData.type === 'reversal') {
                throw new HttpsError('failed-precondition', 'Cannot revert a reversal');
            }

            const userId = txData.userId;
            // Handle legacy transactions where 'credits' was used instead of 'amount'
            const amount = txData.amount !== undefined ? txData.amount : txData.credits;

            if (amount === undefined || amount === null) {
                throw new HttpsError('internal', 'Transaction has no amount or credits field');
            }
            const userRef = db.collection('users').doc(userId);
            const userDoc = await t.get(userRef);

            if (!userDoc.exists) {
                throw new HttpsError('not-found', 'User not found');
            }

            const currentCredits = userDoc.data().credits || 0;
            let newCredits;
            let reversalType;

            // Determine effective reversal
            // If original was 'usage' (subtracted), we add back.
            // If original was 'payment' or 'admin_add' (added), we subtract.
            // If original was 'refund' (added), we subtract.

            if (txData.type === 'usage' || (txData.amount < 0)) { // Assuming usage is positive amount in DB but logically subtracted, wait. My usage logic subtracted amount.
                // In generateImage: credits: currentCredits - COST (5)
                // Transaction logged: amount: 5
                // So if type is usage, we add it back.
                newCredits = currentCredits + amount;
                reversalType = 'refund'; // Effectively a refund
            } else {
                // Payment, admin_add, refund. Typically these ADD credits.
                // So we subtract.
                if (currentCredits < amount) {
                    // Should we allow negative? Or block?
                    // Let's allow negative for logic consistency or block.
                    // Let's block to stay safe? No, admin might want to correct.
                    // But let's allow going to 0 or negative if needed?
                    // Let's just calculate.
                }
                newCredits = currentCredits - amount;
                reversalType = 'correction';
            }

            // Allow negative balance if reverting a payment that was spent?
            // Ideally yes, user owes money.

            // 1. Mark original as reverted
            t.update(txRef, { reverted: true, revertedAt: admin.firestore.FieldValue.serverTimestamp() });

            // 2. Create reversal transaction
            const newTxRef = db.collection('transactions').doc();
            t.set(newTxRef, {
                userId,
                type: 'reversal',
                amount: amount, // Keep same magnitude or show relative?
                // Let's say amount is always magnitude.
                // But context matters.
                // Let's just say "revert_of"
                revertOf: transactionId,
                description: `Revert of ${txData.type} (${transactionId})`,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });

            // 3. Update user credits
            t.update(userRef, {
                credits: newCredits,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });
        });

        return { success: true };

    } catch (error) {
        console.error("Revert failed:", error);
        throw error;
    }
});

// ✅ SECURE: Auth Trigger to create user document automatically on signup
exports.onUserCreated = functions.auth.user().onCreate(async (user) => {
    console.log("Auth Trigger: New user signed up", user.email, user.uid);

    try {
        const userRef = db.collection('users').doc(user.uid);

        // Check if this is the admin
        const adminEmail = process.env.ADMIN_EMAIL;
        const role = (user.email === adminEmail) ? 'admin' : 'user';

        await userRef.set({
            email: user.email,
            role: role, // 'admin' or 'user'
            credits: 0, // Default starting credits
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        console.log(`Successfully created ${role} profile for ${user.email} (${user.uid})`);
    } catch (error) {
        console.error("Error creating user profile:", error);
    }
});
