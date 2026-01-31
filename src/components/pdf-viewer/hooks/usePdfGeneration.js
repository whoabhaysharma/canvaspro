import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "@/lib/firebase";

export default function usePdfGeneration(selection, pageDims, viewState, setPatches, setSelection, setShowPromptInput) {
    const [isGenerating, setIsGenerating] = useState(false);
    const [prompt, setPrompt] = useState("");

    const handleGenerate = async () => {
        if (!selection || !prompt.trim()) return;
        setIsGenerating(true);
        setShowPromptInput(false);

        try {
            const pageElements = document.querySelectorAll(".react-pdf__Page");
            const targetPageEl = Array.from(pageElements).find(el => el.getAttribute("data-page-number") === String(selection.page));

            if (!targetPageEl) throw new Error("Page element not found");
            const canvas = targetPageEl.querySelector("canvas");
            if (!canvas) throw new Error("Canvas not found");

            const tempCanvas = document.createElement("canvas");

            const pageRect = targetPageEl.getBoundingClientRect();

            // Logic for HighDPI Canvas Cutout
            const ratioX = canvas.width / (pageRect.width / viewState.scale);
            const ratioY = canvas.height / (pageRect.height / viewState.scale);

            const srcX = selection.x * ratioX;
            const srcY = selection.y * ratioY;
            const srcW = selection.width * ratioX;
            const srcH = selection.height * ratioY;

            // Calculate optimal resolution multiplier based on PDF's native resolution
            const dims = pageDims[selection.page];
            if (!dims || !dims.pdfWidth) {
                throw new Error("Page dimensions not available");
            }

            // Calculate how much larger the PDF is compared to our canvas rendering
            const resolutionMultiplier = dims.pdfWidth / dims.width;

            tempCanvas.width = srcW * resolutionMultiplier;
            tempCanvas.height = srcH * resolutionMultiplier;

            const ctx = tempCanvas.getContext("2d");
            // Scale up the context to draw at higher resolution
            ctx.scale(resolutionMultiplier, resolutionMultiplier);
            ctx.drawImage(canvas, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

            const base64Image = tempCanvas.toDataURL("image/png");

            const generateImage = httpsCallable(functions, 'generateImage');
            const result = await generateImage({
                image: base64Image,
                prompt: prompt
            });

            if (result.data.success) {
                const newImage = `data:${result.data.mimeType};base64,${result.data.image}`;

                const newPatch = {
                    id: crypto.randomUUID(),
                    page: selection.page,
                    x: selection.x,
                    y: selection.y,
                    width: selection.width,
                    height: selection.height,
                    image: newImage
                };

                setPatches(prev => [...prev, newPatch]);
                setSelection(null);
            } else {
                throw new Error(result.data.error || "Generation failed");
            }
        } catch (error) {
            console.error(error);
            alert("Generation failed: " + error.message);
        } finally {
            setIsGenerating(false);
            setPrompt("");
        }
    };

    return { isGenerating, prompt, setPrompt, handleGenerate };
}
