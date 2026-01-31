"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { ZoomIn, ZoomOut, Download, X, Scan, Upload, Loader2, GripVertical, Trash2, Send } from "lucide-react";
import Moveable from "react-moveable";
import { PDFDocument } from "pdf-lib";
import { httpsCallable } from "firebase/functions";
import { functions } from "@/lib/firebase";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

// Set worker path
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

// --- Main Component ---
export default function AdvancedPdfViewer() {
    const [file, setFile] = useState(null);
    const [numPages, setNumPages] = useState(0);
    const [scale, setScale] = useState(1.0);
    const [isSelectionMode, setIsSelectionMode] = useState(false);
    const [patches, setPatches] = useState([]);
    const [activePatchId, setActivePatchId] = useState(null);
    const [pageDims, setPageDims] = useState({});
    const [pendingSelection, setPendingSelection] = useState(null);
    const [isGenerating, setIsGenerating] = useState(false);

    const containerRef = useRef(null);
    const pageRefs = useRef({});

    // --- Image Generation Logic ---
    const captureSelection = useCallback(async (pageNum, rect) => {
        const pageWrapper = pageRefs.current[pageNum];
        if (!pageWrapper) {
            console.error('Page wrapper not found for page:', pageNum);
            return null;
        }

        const canvas = pageWrapper.querySelector("canvas");
        if (!canvas) {
            console.error('Canvas not found for page:', pageNum);
            return null;
        }

        console.log('Capturing selection:', {
            pageNum,
            rect,
            canvasSize: { width: canvas.width, height: canvas.height },
            pageDims: pageDims[pageNum]
        });

        // Calculate the scale ratio between canvas and displayed page
        const pageDim = pageDims[pageNum];
        if (!pageDim) {
            console.error('Page dimensions not found for page:', pageNum);
            return null;
        }

        // The canvas internal resolution vs displayed size
        const scaleX = canvas.width / pageDim.width;
        const scaleY = canvas.height / pageDim.height;

        console.log('Scale ratios:', { scaleX, scaleY });

        // Create a canvas for the cropped region
        const cropCanvas = document.createElement("canvas");
        cropCanvas.width = rect.width * scaleX;
        cropCanvas.height = rect.height * scaleY;

        const ctx = cropCanvas.getContext("2d");
        if (!ctx) return null;

        // Draw the selected region from the source canvas
        ctx.drawImage(
            canvas,
            rect.x * scaleX,  // Source X
            rect.y * scaleY,  // Source Y
            rect.width * scaleX,  // Source width
            rect.height * scaleY, // Source height
            0,  // Dest X
            0,  // Dest Y
            cropCanvas.width,  // Dest width
            cropCanvas.height  // Dest height
        );

        const dataURL = cropCanvas.toDataURL("image/png", 1.0);
        console.log('Captured image data URL length:', dataURL.length);
        console.log('Captured image dimensions:', { width: cropCanvas.width, height: cropCanvas.height });

        return dataURL;
    }, [pageDims]);

    // --- Handlers ---
    const onFileChange = (e) => {
        if (e.target.files?.[0]) {
            setFile(e.target.files[0]);
            setPatches([]);
        }
    };

    const handleSelection = async (pageNum, rect) => {
        const imageData = await captureSelection(pageNum, rect);
        if (imageData) {
            // Store the selection and show prompt popup
            setPendingSelection({
                pageNum,
                rect,
                imageData
            });
        }
    };

    const handleGenerateImage = async (prompt) => {
        if (!pendingSelection) return;

        setIsGenerating(true);
        try {
            const generateImage = httpsCallable(functions, 'generateImage');
            const result = await generateImage({
                image: pendingSelection.imageData,
                prompt: prompt
            });

            if (result.data.success) {
                console.log('✅ Image generated successfully');
                console.log('MIME Type:', result.data.mimeType);
                console.log('Image data length:', result.data.image?.length);

                const generatedImageData = `data:${result.data.mimeType};base64,${result.data.image}`;
                console.log('Data URL prefix:', generatedImageData.substring(0, 50));

                const newPatch = {
                    id: Date.now().toString(),
                    page: pendingSelection.pageNum,
                    ...pendingSelection.rect,
                    image: generatedImageData,
                    rotation: 0,
                };

                console.log('Patch created:', { id: newPatch.id, page: newPatch.page, rect: { x: newPatch.x, y: newPatch.y, width: newPatch.width, height: newPatch.height } });

                setPatches((prev) => [...prev, newPatch]);
                setActivePatchId(newPatch.id);
                setPendingSelection(null);
                setIsSelectionMode(false);
            } else {
                throw new Error(result.data.error || "Generation failed");
            }
        } catch (error) {
            console.error("Image generation error:", error);
            alert("Failed to generate image: " + error.message);
        } finally {
            setIsGenerating(false);
        }
    };

    const handleCancelPrompt = () => {
        setPendingSelection(null);
    };

    return (
        <div className="flex flex-col h-screen bg-[#0f0f0f] text-white overflow-hidden">
            {/* TOOLBAR */}
            <div className="h-16 border-b border-white/10 flex items-center justify-between px-6 bg-[#1a1a1a] z-50">
                <div className="flex items-center gap-4">
                    <h1 className="font-bold tracking-tighter text-xl">PDF<span className="text-indigo-500">PRO</span></h1>
                    {file && <span className="text-xs text-neutral-500 font-mono bg-white/5 px-2 py-1 rounded">{file.name}</span>}
                </div>

                <div className="flex items-center gap-2">
                    <div className="flex items-center bg-neutral-800 rounded-lg p-1 mr-4">
                        <button onClick={() => setScale(s => Math.max(0.2, s - 0.1))} className="p-2 hover:bg-neutral-700 rounded transition-colors"><ZoomOut size={18} /></button>
                        <span className="w-16 text-center text-sm font-mono">{Math.round(scale * 100)}%</span>
                        <button onClick={() => setScale(s => Math.min(4, s + 0.1))} className="p-2 hover:bg-neutral-700 rounded transition-colors"><ZoomIn size={18} /></button>
                    </div>

                    <button
                        onClick={() => setIsSelectionMode(!isSelectionMode)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${isSelectionMode ? 'bg-indigo-600' : 'bg-neutral-800 hover:bg-neutral-700'}`}
                    >
                        <Scan size={18} /> {isSelectionMode ? "Cancel Selection" : "Select Area"}
                    </button>
                </div>
            </div>

            {/* VIEWER AREA */}
            <div ref={containerRef} className="flex-1 overflow-auto p-12 scrollbar-hide">
                {!file ? (
                    <div className="h-full flex items-center justify-center">
                        <label className="flex flex-col items-center gap-4 p-12 border-2 border-dashed border-white/10 rounded-3xl hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-all cursor-pointer">
                            <Upload size={48} className="text-neutral-600" />
                            <div className="text-center">
                                <p className="font-medium">Click to upload or drag PDF</p>
                                <p className="text-sm text-neutral-500">Supports high-res documents</p>
                            </div>
                            <input type="file" className="hidden" accept="application/pdf" onChange={onFileChange} />
                        </label>
                    </div>
                ) : (
                    <Document
                        file={file}
                        onLoadSuccess={({ numPages }) => setNumPages(numPages)}
                        className="flex flex-row items-start gap-8"
                    >
                        {Array.from(new Array(numPages), (_, i) => i + 1).map((pageNum) => (
                            <div
                                key={pageNum}
                                ref={el => pageRefs.current[pageNum] = el}
                                className="relative shadow-[0_20px_50px_rgba(0,0,0,0.5)] bg-white group"
                            >
                                <Page
                                    pageNumber={pageNum}
                                    scale={scale}
                                    width={800} // Standard base width
                                    renderTextLayer={false}
                                    renderAnnotationLayer={false}
                                    loading={<div className="h-[1100px] w-[800px] bg-neutral-900 animate-pulse" />}
                                    onLoadSuccess={(page) => {
                                        const vp = page.getViewport({ scale });
                                        setPageDims(prev => ({ ...prev, [pageNum]: { width: vp.width, height: vp.height } }));
                                    }}
                                    canvasProps={{
                                        style: { width: '100%', height: '100%', imageRendering: 'auto' }
                                    }}
                                />

                                {/* PATCH RENDERING */}
                                {patches.filter(p => p.page === pageNum).map(patch => (
                                    <MoveableElement
                                        key={patch.id}
                                        patch={patch}
                                        isActive={activePatchId === patch.id}
                                        onSelect={() => setActivePatchId(patch.id)}
                                        onUpdate={(updates) => setPatches(ps => ps.map(p => p.id === patch.id ? { ...p, ...updates } : p))}
                                        onDelete={() => setPatches(ps => ps.filter(p => p.id !== patch.id))}
                                    />
                                ))}

                                {/* SELECTION OVERLAY */}
                                {isSelectionMode && (
                                    <SelectionLayer onComplete={(rect) => handleSelection(pageNum, rect)} />
                                )}
                            </div>
                        ))}
                    </Document>
                )}
            </div>

            {/* PROMPT POPUP */}
            {pendingSelection && (
                <PromptPopup
                    onSubmit={handleGenerateImage}
                    onCancel={handleCancelPrompt}
                    isGenerating={isGenerating}
                />
            )}
        </div>
    );
}

// --- Helper Components ---

function MoveableElement({ patch, isActive, onSelect, onUpdate, onDelete }) {
    const ref = useRef(null);

    return (
        <>
            <div
                ref={ref}
                onClick={onSelect}
                className={`absolute z-20 cursor-move bg-white ${isActive ? 'ring-2 ring-indigo-500' : ''}`}
                style={{
                    left: patch.x,
                    top: patch.y,
                    width: patch.width,
                    height: patch.height,
                    transform: `rotate(${patch.rotation}deg)`
                }}
            >
                <img src={patch.image} className="w-full h-full object-cover select-none" draggable={false} alt="Patch" />
                {isActive && (
                    <button onClick={onDelete} className="absolute -top-3 -right-3 p-1.5 bg-red-500 rounded-full hover:bg-red-600 transition-colors">
                        <Trash2 size={12} />
                    </button>
                )}
            </div>
            {isActive && (
                <Moveable
                    target={ref}
                    draggable={true}
                    rotatable={true}
                    onDrag={({ left, top }) => onUpdate({ x: left, y: top })}
                    onRotate={({ rotate }) => onUpdate({ rotation: rotate })}
                />
            )}
        </>
    );
}

function SelectionLayer({ onComplete }) {
    const [start, setStart] = useState(null);
    const [current, setCurrent] = useState(null);

    const handleMouseDown = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setStart({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    };

    const handleMouseMove = (e) => {
        if (!start) return;
        const rect = e.currentTarget.getBoundingClientRect();
        setCurrent({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    };

    const handleMouseUp = () => {
        if (start && current) {
            const rect = {
                x: Math.min(start.x, current.x),
                y: Math.min(start.y, current.y),
                width: Math.abs(current.x - start.x),
                height: Math.abs(current.y - start.y)
            };
            if (rect.width > 5) onComplete(rect);
        }
        setStart(null);
        setCurrent(null);
    };

    return (
        <div
            className="absolute inset-0 z-40 cursor-crosshair bg-transparent"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
        >
            {start && current && (
                <div
                    className="absolute border-2 border-indigo-500 bg-indigo-500/20"
                    style={{
                        left: Math.min(start.x, current.x),
                        top: Math.min(start.y, current.y),
                        width: Math.abs(current.x - start.x),
                        height: Math.abs(current.y - start.y)
                    }}
                />
            )}
        </div>
    );
}

// PromptPopup Component
function PromptPopup({ onSubmit, onCancel, isGenerating }) {
    const [prompt, setPrompt] = useState('');
    const inputRef = useRef(null);

    useEffect(() => {
        if (inputRef.current) {
            inputRef.current.focus();
        }
    }, []);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (prompt.trim() && !isGenerating) {
            onSubmit(prompt);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-neutral-800 border border-neutral-700 rounded-lg shadow-2xl w-[400px] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">Generate AI Image</span>
                    <button
                        onClick={onCancel}
                        disabled={isGenerating}
                        className="text-neutral-500 hover:text-neutral-300 transition-colors disabled:opacity-50"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                    <input
                        ref={inputRef}
                        type="text"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Describe what to generate..."
                        disabled={isGenerating}
                        className="bg-neutral-900 border border-neutral-700 rounded px-3 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-indigo-500 transition-colors disabled:opacity-50"
                        onKeyDown={(e) => {
                            if (e.key === 'Escape' && !isGenerating) onCancel();
                        }}
                    />
                    <button
                        type="submit"
                        className="bg-indigo-600 hover:bg-indigo-500 text-white rounded px-4 py-2 flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={!prompt.trim() || isGenerating}
                    >
                        {isGenerating ? (
                            <>
                                <Loader2 size={16} className="animate-spin" />
                                Generating...
                            </>
                        ) : (
                            <>
                                <Send size={16} />
                                Generate
                            </>
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}