import { db } from './firebase';
import {
    collection,
    addDoc,
    updateDoc,
    setDoc,
    doc,
    getDoc,
    query,
    where,
    getDocs,
    orderBy,
    startAfter,
    limit,
    serverTimestamp
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { httpsCallable } from "firebase/functions";
import { functions } from './firebase';

// Admin configuration
export const ADMIN_CONFIG = {
    ADMIN_EMAIL: process.env.NEXT_PUBLIC_ADMIN_EMAIL,
};

// Check if current user is admin
export function isAdmin(userEmail) {
    return userEmail === ADMIN_CONFIG.ADMIN_EMAIL;
}

// Admin function to add credits to any user
export async function addCreditsToUserByEmail(userEmail, credits, reason = 'Admin credit addition') {
    try {
        const addCreditsFunction = httpsCallable(functions, 'addCreditsToUser');
        const result = await addCreditsFunction({
            userEmail,
            credits,
            reason
        });

        return result.data;
    } catch (error) {
        console.error('Error adding credits to user:', error);
        throw error;
    }
}

// Get all users (admin only) - Paginated
export const getAllUsers = async (pageSize = 10, nextPageToken = null) => {
    try {
        const getAllUsersFunction = httpsCallable(functions, 'getAllUsers');
        const result = await getAllUsersFunction({ pageSize, nextPageToken });
        // Result.data contains { users, nextPageToken, success }
        return result.data;
    } catch (error) {
        console.error("Error fetching users:", error);
        throw error;
    }
};

export const getUserTransactions = async (targetUserId, pageSize = 10, nextPageToken = null) => {
    try {
        const getUserTransactionsFunction = httpsCallable(functions, 'getUserTransactions');
        const result = await getUserTransactionsFunction({ targetUserId, pageSize, nextPageToken });
        // Result.data contains { transactions, nextPageToken }
        return result.data;
    } catch (error) {
        console.error("Error fetching transactions:", error);
        throw error;
    }
};

// Get my own transactions - Paginated (Direct Firestore, In-Memory Sort)
export const getMyTransactions = async (pageSize = 10, startAfterDoc = null) => {
    try {
        const auth = getAuth();
        const user = auth.currentUser;

        if (!user) {
            throw new Error("User must be authenticated to fetch transactions.");
        }

        // Fetch ALL transactions for this user (avoids composite index requirement)
        const q = query(
            collection(db, 'transactions'),
            where('userId', '==', user.uid)
        );

        const snapshot = await getDocs(q);

        // Convert to array and handle data
        const allTransactions = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                amount: data.amount !== undefined ? data.amount : data.credits,
                createdAt: data.createdAt?.toDate()?.toISOString(),
                _rawCreatedAt: data.createdAt, // Keep for sorting
                _doc: doc
            };
        });

        // Sort descending (newest first)
        allTransactions.sort((a, b) => {
            const timeA = a._rawCreatedAt?.seconds || 0;
            const timeB = b._rawCreatedAt?.seconds || 0;
            return timeB - timeA;
        });

        // Manual Pagination logic
        let startIndex = 0;
        if (startAfterDoc) {
            const lastDocId = startAfterDoc.id;
            const lastIndex = allTransactions.findIndex(t => t.id === lastDocId);
            if (lastIndex !== -1) {
                startIndex = lastIndex + 1;
            }
        }

        const paginatedTransactions = allTransactions.slice(startIndex, startIndex + pageSize);
        const lastItem = paginatedTransactions[paginatedTransactions.length - 1];

        return {
            transactions: paginatedTransactions,
            // Pass the original doc object of the last item as the token
            nextPageToken: (lastItem && startIndex + pageSize < allTransactions.length) ? lastItem._doc : null
        };

    } catch (error) {
        console.error("Error fetching my transactions:", error);
        throw error;
    }
};

export const revertTransaction = async (transactionId) => {
    try {
        const revertTransactionFunction = httpsCallable(functions, 'revertTransaction');
        const result = await revertTransactionFunction({ transactionId });
        return result.data;
    } catch (error) {
        console.error("Error reverting transaction:", error);
        throw error;
    }
};

// Ensure user document exists - Direct Firestore access (no cloud function needed)
export async function ensureUserDocument(userId, userEmail) {
    try {
        if (!userId || !userEmail) {
            throw new Error('User ID and email are required');
        }

        const userRef = doc(db, 'users', userId);
        const userDoc = await getDoc(userRef);

        if (!userDoc.exists()) {
            console.log(`User document not found for ${userEmail}. Waiting for backend trigger to create it.`);
            // Secure Mode: We do NOT create the document from client.
            // The Cloud Function 'onUserCreated' will handle this.
        }

        return {
            success: true,
            userId: userId,
            email: userEmail
        };
    } catch (error) {
        console.error('Error ensuring user document:', error);
        throw error;
    }
}

// Update user credits
export async function updateUserCredits(userId, creditsToAdd) {
    try {
        const userRef = doc(db, 'users', userId);
        const userDoc = await getDoc(userRef);

        let currentCredits = 0;
        if (userDoc.exists()) {
            currentCredits = userDoc.data().credits || 0;
        }

        const newCredits = currentCredits + creditsToAdd;

        await updateDoc(userRef, {
            credits: newCredits,
            updatedAt: serverTimestamp()
        });

        return newCredits;
    } catch (error) {
        console.error('Error updating user credits:', error);
        throw error;
    }
}

// Deduct credits for AI generation
export async function deductCredits(userId, creditsToDeduct = 1) {
    try {
        const userRef = doc(db, 'users', userId);
        const userDoc = await getDoc(userRef);

        if (!userDoc.exists()) {
            throw new Error('User not found');
        }

        const userData = userDoc.data();
        const currentCredits = userData.credits || 0;

        if (currentCredits < creditsToDeduct) {
            throw new Error('Insufficient credits');
        }

        const newCredits = currentCredits - creditsToDeduct;

        await updateDoc(userRef, {
            credits: newCredits,
            updatedAt: serverTimestamp()
        });

        // Create transaction record for credit usage
        await createTransactionRecord(userId, {
            type: 'credit_usage',
            credits: -creditsToDeduct,
            description: 'AI patch generation'
        });

        return newCredits;
    } catch (error) {
        console.error('Error deducting credits:', error);
        throw error;
    }
}

// Get user credits
export async function getUserCredits(userId) {
    try {
        const userRef = doc(db, 'users', userId);
        const userDoc = await getDoc(userRef);

        if (userDoc.exists()) {
            return userDoc.data().credits || 0;
        }
        return 0;
    } catch (error) {
        console.error('Error getting user credits:', error);
        return 0;
    }
}

// Create transaction record
export async function createTransactionRecord(userId, transactionData) {
    try {
        const transaction = {
            userId,
            ...transactionData,
            createdAt: serverTimestamp()
        };

        await addDoc(collection(db, 'transactions'), transaction);
    } catch (error) {
        console.error('Error creating transaction record:', error);
        throw error;
    }
}
