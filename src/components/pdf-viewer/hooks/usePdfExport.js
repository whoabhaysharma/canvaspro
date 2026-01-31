import { useState } from "react";
import { PDFDocument, degrees } from "pdf-lib";

export default function usePdfExport(file, pageOrder, pageDims, patches) {
    const [isExporting, setIsExporting] = useState(false);

    const handleExportPdf = async () => {
        if (!file) return;
        setIsExporting(true);
        try {
            const fileBuffer = await file.arrayBuffer();
            const originalPdf = await PDFDocument.load(fileBuffer);
            const finalPdf = await PDFDocument.create();
            const sourcePages = await finalPdf.copyPages(originalPdf, pageOrder.map(p => p - 1));

            for (let i = 0; i < sourcePages.length; i++) {
                const page = sourcePages[i];
                finalPdf.addPage(page);
                const originalPageNum = pageOrder[i];

                const dims = pageDims[originalPageNum];
                const { width: pdfWidth, height: pdfHeight } = page.getSize();

                const domWidth = dims ? dims.width : pdfWidth;
                const domHeight = dims ? dims.height : pdfHeight;

                const pagePatches = patches.filter(p => p.page === originalPageNum);

                for (const patch of pagePatches) {
                    // Pre-process image with filters if needed
                    let finalImageBytes = patch.image;
                    const filters = patch.filters;

                    // If we have filters, we need to apply them to the image buffer
                    // We can't apply CSS filters directly to PDF, so we use a canvas
                    if (filters) {
                        const img = new Image();
                        img.src = patch.image;
                        await new Promise(resolve => img.onload = resolve);

                        const canvas = document.createElement('canvas');
                        canvas.width = img.naturalWidth;
                        canvas.height = img.naturalHeight;
                        const ctx = canvas.getContext('2d');

                        // Apply Filters (Brightness, Contrast, Blur)
                        ctx.filter = `brightness(${filters.brightness}%) contrast(${filters.contrast}%) blur(${filters.blur}px)`;
                        ctx.drawImage(img, 0, 0);

                        // Apply Noise Overlay
                        if (filters.noise > 0) {
                            const w = canvas.width;
                            const h = canvas.height;
                            const idata = ctx.getImageData(0, 0, w, h);
                            const noiseStrength = filters.noise / 100;

                            for (let i = 0; i < idata.data.length; i += 4) {
                                if (Math.random() < 0.5) {
                                    const variance = (Math.random() - 0.5) * 50 * noiseStrength;
                                    idata.data[i] = Math.min(255, Math.max(0, idata.data[i] + variance));
                                    idata.data[i + 1] = Math.min(255, Math.max(0, idata.data[i + 1] + variance));
                                    idata.data[i + 2] = Math.min(255, Math.max(0, idata.data[i + 2] + variance));
                                }
                            }
                            ctx.putImageData(idata, 0, 0);
                        }

                        // Apply Feathering (Smooth Edges) using Alpha Mask
                        if (filters.feather > 0) {
                            // Get dimension scaling relative to the original PDF patch size vs canvas size
                            // But here we are working on the internal image resolution. 
                            // The 'feather' value is in pixels. We need to scale it if the image is high-res.
                            // Heuristic: We'll assume the feather value provided by UI is for visual display.
                            // We should scale it by resolutionMultiplier approximately.
                            // For simplicity, we just use the raw value, which might be subtle on high-res.
                            // Let's multiply by 2 to be safe for high-res images.
                            const f = filters.feather * 2;

                            const w = canvas.width;
                            const h = canvas.height;
                            const imageData = ctx.getImageData(0, 0, w, h);
                            const data = imageData.data;

                            for (let y = 0; y < h; y++) {
                                for (let x = 0; x < w; x++) {
                                    // Calculate distance to nearest edge
                                    const distLeft = x;
                                    const distRight = w - x;
                                    const distTop = y;
                                    const distBottom = h - y;
                                    const minDist = Math.min(distLeft, distRight, distTop, distBottom);

                                    if (minDist < f) {
                                        // Linear fade
                                        const alphaFactor = minDist / f;
                                        const i = (y * w + x) * 4;
                                        data[i + 3] = data[i + 3] * alphaFactor;
                                    }
                                }
                            }
                            ctx.putImageData(imageData, 0, 0);
                        }

                        finalImageBytes = canvas.toDataURL('image/png');
                    }


                    const pngImage = await finalPdf.embedPng(finalImageBytes);
                    const x = (patch.x / domWidth) * pdfWidth;
                    const w = (patch.width / domWidth) * pdfWidth;
                    const h = (patch.height / domHeight) * pdfHeight;
                    const y = pdfHeight - ((patch.y / domHeight) * pdfHeight) - ((patch.height / domHeight) * pdfHeight);

                    // Map UI Blend Modes to PDF-Lib Blend Modes
                    // pdf-lib enum: Normal, Multiply, Screen, Overlay, Darken, Lighten, ColorDodge, ColorBurn...
                    // We pass string directly if it matches (case insensitive usually, but pdf-lib uses specific constants)
                    // Actually pdf-lib expects BlendMode enum values.
                    // We need to import BlendMode or just pass the string which often works if typed correctly?
                    // No, `drawImage` options takes `blendMode`.
                    // Let's assume standard strings work or map them.
                    let pdfBlendMode = undefined;
                    if (filters?.blendMode) {
                        const map = {
                            multiply: 'Multiply',
                            screen: 'Screen',
                            overlay: 'Overlay',
                            darken: 'Darken',
                            lighten: 'Lighten',
                            normal: 'Normal'
                        };
                        pdfBlendMode = map[filters.blendMode];
                    }

                    page.drawImage(pngImage, {
                        x,
                        y,
                        width: w,
                        height: h,
                        rotate: degrees(patch.rotation || 0),
                        opacity: (filters?.opacity ?? 100) / 100,
                        blendMode: pdfBlendMode
                    });
                }
            }

            const pdfBytes = await finalPdf.save();
            const blob = new Blob([pdfBytes], { type: "application/pdf" });
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = "vakeel_export.pdf";
            link.click();
        } catch (err) {
            console.error(err);
            alert("Export error: " + err.message);
        } finally {
            setIsExporting(false);
        }
    };

    return { isExporting, handleExportPdf };
}
