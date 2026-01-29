const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { GoogleGenAI } = require("@google/genai");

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
                    { text: `Strictly preserve the font style, orientation, color fading, background texture, and any distortion/blur effects from the provided image. Generate a new image where the content is changed according to this prompt: "${prompt}". The output must look exactly like it belongs in the original image's context.` },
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
                mimeType: mimeTypeVal
            };
        } else {
            console.warn("No image data found in stream.");
            return { success: false, error: "No image generated from stream" };
        }

    } catch (error) {
        console.error("Gemini Generation Error:", error);
        throw new HttpsError('internal', 'Failed to generate image', error.message);
    }
});
