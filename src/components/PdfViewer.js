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

    // Zoom & Pan State
    const [visualScale, setVisualScale] = useState(1.0); // Current visible scale (smooth)
    const [renderScale, setRenderScale] = useState(1.0); // PDF render resolution (debounced)
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [isPanning, setIsPanning] = useState(false);

    const [isSelectionMode, setIsSelectionMode] = useState(false);
    const [patches, setPatches] = useState([]);
    const [activePatchId, setActivePatchId] = useState(null);
    const [pageDims, setPageDims] = useState({});
    const [pendingSelection, setPendingSelection] = useState(null);
    const [isGenerating, setIsGenerating] = useState(false);

    const containerRef = useRef(null);
    const contentRef = useRef(null);
    const pageRefs = useRef({});
    const renderTimeout = useRef(null);
    const panStart = useRef(null);

    // Debounced render scale update
    useEffect(() => {
        if (renderTimeout.current) clearTimeout(renderTimeout.current);
        // Only update render scale if significant difference to prevent unnecessary re-renders
        if (Math.abs(visualScale - renderScale) > 0.05) {
            renderTimeout.current = setTimeout(() => {
                setRenderScale(visualScale);
            }, 300); // 300ms debounce
        }
    }, [visualScale, renderScale]);

    // --- Image Generation Logic ---
    const captureSelection = useCallback(async (pageNum, rect) => {
        // ... (Logic remains same, reliant on pageRefs which are stable)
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

        // High-quality capture settings
        // We upscale slightly to ensure the displayed image looks sharp even with subpixel positioning
        const CAPTURE_SCALE = 2.0;

        // Use rounded coordinates to map to exact pixels
        const rX = Math.round(rect.x * scaleX);
        const rY = Math.round(rect.y * scaleY);
        const rW = Math.round(rect.width * scaleX);
        const rH = Math.round(rect.height * scaleY);

        // Create a canvas for the cropped region
        const cropCanvas = document.createElement("canvas");
        cropCanvas.width = rW * CAPTURE_SCALE;
        cropCanvas.height = rH * CAPTURE_SCALE;

        const ctx = cropCanvas.getContext("2d");
        if (!ctx) return null;

        // Enable high quality image smoothing
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Draw the selected region from the source canvas
        ctx.drawImage(
            canvas,
            rX,  // Source X (exact pixel)
            rY,  // Source Y (exact pixel)
            rW,  // Source width (exact pixel count)
            rH,  // Source height (exact pixel count)
            0,  // Dest X
            0,  // Dest Y
            cropCanvas.width,  // Dest width
            cropCanvas.height  // Dest height
        );

        const dataURL = cropCanvas.toDataURL("image/png", 1.0);
        return dataURL;
    }, [pageDims]);

    // --- Handlers ---
    const onFileChange = (e) => {
        if (e.target.files?.[0]) {
            setFile(e.target.files[0]);
            setPatches([]);
            setPan({ x: 0, y: 0 });
            setVisualScale(1.0);
            setRenderScale(1.0);
        }
    };

    const handleSelection = async (pageNum, rect) => {
        // Adjust rect for the current CSS zoom level (visual vs render)
        const cssScale = visualScale / renderScale;
        const adjustedRect = {
            x: rect.x / cssScale,
            y: rect.y / cssScale,
            width: rect.width / cssScale,
            height: rect.height / cssScale
        };

        const imageData = await captureSelection(pageNum, adjustedRect);
        if (imageData) {
            setPendingSelection({ pageNum, rect: adjustedRect, imageData });
        }
    };

    const handleGenerateImage = async (prompt) => {
        if (!pendingSelection) return;

        setIsGenerating(true);
        try {
            // DEBUG: Bypass API for testing (keep debug mode for now as requested previously)
            // console.log("DEBUG: Skipping API call...");
            // const generatedImageData = pendingSelection.imageData;

            // Restore API Call logic
            const generateImage = httpsCallable(functions, 'generateImage');
            const result = await generateImage({
                image: pendingSelection.imageData,
                prompt: prompt
            });
            if (!result.data.success) throw new Error(result.data.error);
            const generatedImageData = `data:${result.data.mimeType};base64,${result.data.image}`;

            if (true) {
                const newPatch = {
                    id: Date.now().toString(),
                    page: pendingSelection.pageNum,
                    ...pendingSelection.rect,
                    image: generatedImageData,
                    rotation: 0,
                };

                setPatches((prev) => [...prev, newPatch]);
                setActivePatchId(newPatch.id);
                setPendingSelection(null);
                setIsSelectionMode(false);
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

    // --- Zoom & Pan Logic ---

    // Handle Wheel Events (Zoom & Pan)
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const handleWheel = (e) => {
            if (e.ctrlKey || e.metaKey) {
                // ZOOM
                e.preventDefault();
                const zoomIntensity = 0.001; // Adjust for smoothness
                const delta = -e.deltaY * zoomIntensity;
                const newScale = Math.min(Math.max(0.2, visualScale + (visualScale * delta)), 5);
                setVisualScale(newScale);
            } else {
                // PAN (Standard Scroll or Shift+Scroll)
                // If we want "Figma-like" free panning, we typically disable native scroll
                // But keeping native scroll behavior for vertical is often expected unless in a "canvas" mode.
                // Request said "make it smooth like figma and don't show default scrolls"
                e.preventDefault();
                setPan(p => ({
                    x: p.x - e.deltaX,
                    y: p.y - e.deltaY
                }));
            }
        };

        container.addEventListener('wheel', handleWheel, { passive: false });
        return () => container.removeEventListener('wheel', handleWheel);
    }, [visualScale]); // Dep on visualScale for relative zoom calc

    // Handle Pan Interaction (Space+Drag or Middle Click)
    const handleMouseDown = (e) => {
        if (e.button === 1 || (e.button === 0 && e.code === 'Space')) {
            setIsPanning(true);
            panStart.current = { x: e.clientX, y: e.clientY };
            e.preventDefault();
        }
    };

    const handleMouseMove = (e) => {
        if (isPanning) {
            const dx = e.clientX - panStart.current.x;
            const dy = e.clientY - panStart.current.y;
            setPan(p => ({ x: p.x + dx, y: p.y + dy }));
            panStart.current = { x: e.clientX, y: e.clientY };
        }
    };

    const handleMouseUp = () => {
        setIsPanning(false);
    };

    // Keyboard event listener for deletion
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
            if ((e.key === 'Delete' || e.key === 'Backspace') && activePatchId) {
                setPatches(prev => prev.filter(p => p.id !== activePatchId));
                setActivePatchId(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activePatchId]);


    return (
        <div
            className="flex flex-col h-screen bg-[#0f0f0f] text-white overflow-hidden"
            onMouseUp={handleMouseUp}
            onMouseMove={handleMouseMove}
        >
            {/* TOOLBAR */}
            <div className="h-16 border-b border-white/10 flex items-center justify-between px-6 bg-[#1a1a1a] z-50">
                <div className="flex items-center gap-4">
                    <h1 className="font-bold tracking-tighter text-xl">PDF<span className="text-indigo-500">PRO</span></h1>
                    {file && <span className="text-xs text-neutral-500 font-mono bg-white/5 px-2 py-1 rounded">{file.name}</span>}
                </div>

                <div className="flex items-center gap-2">
                    <div className="flex items-center bg-neutral-800 rounded-lg p-1 mr-4">
                        <button onClick={() => setVisualScale(s => Math.max(0.2, s - 0.1))} className="p-2 hover:bg-neutral-700 rounded transition-colors"><ZoomOut size={18} /></button>
                        <span className="w-16 text-center text-sm font-mono">{Math.round(visualScale * 100)}%</span>
                        <button onClick={() => setVisualScale(s => Math.min(4, s + 0.1))} className="p-2 hover:bg-neutral-700 rounded transition-colors"><ZoomIn size={18} /></button>
                    </div>

                    <button
                        onClick={() => setIsSelectionMode(!isSelectionMode)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${isSelectionMode ? 'bg-indigo-600' : 'bg-neutral-800 hover:bg-neutral-700'}`}
                    >
                        <Scan size={18} /> {isSelectionMode ? "Cancel Selection" : "Select Area"}
                    </button>
                </div>
            </div>

            {/* MAIN CONTENT ROW */}
            <div className="flex flex-1 overflow-hidden">
                {/* VIEWER AREA */}
                <div
                    ref={containerRef}
                    className={`flex-1 overflow-hidden relative cursor-${isPanning ? 'grabbing' : isSelectionMode ? 'crosshair' : 'default'} bg-[#0f0f0f]`}
                    onMouseDown={handleMouseDown}
                >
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
                        <div
                            ref={contentRef}
                            style={{
                                transform: `translate(${pan.x}px, ${pan.y}px) scale(${visualScale / renderScale})`,
                                transformOrigin: '0 0',
                                transition: isPanning ? 'none' : 'transform 0.1s ease-out'
                            }}
                            className="absolute top-0 left-0 p-24 origin-top-left"
                        >
                            <Document
                                file={file}
                                onLoadSuccess={({ numPages }) => setNumPages(numPages)}
                                className="flex flex-col items-center gap-12"
                            >
                                {Array.from(new Array(numPages), (_, i) => i + 1).map((pageNum) => (
                                    <div
                                        key={pageNum}
                                        ref={el => pageRefs.current[pageNum] = el}
                                        className="relative shadow-[0_20px_50px_rgba(0,0,0,0.5)] bg-white group"
                                    >
                                        <Page
                                            pageNumber={pageNum}
                                            scale={renderScale} // Render at high quality
                                            renderTextLayer={false}
                                            renderAnnotationLayer={false}
                                            loading={<div className="w-full aspect-[1/1.414] bg-neutral-900 animate-pulse" />}
                                            onLoadSuccess={(page) => {
                                                const vp = page.getViewport({ scale: renderScale });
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
                        </div>
                    )}
                </div>

                {/* RIGHT SIDE PROPERTIES PANEL */}
                {activePatchId && (
                    <PropertiesPanel
                        patch={patches.find(p => p.id === activePatchId)}
                        onUpdate={(updates) => setPatches(ps => ps.map(p => p.id === activePatchId ? { ...p, ...updates } : p))}
                    />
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
    const tempState = useRef(null); // Track temp state during interactions

    const noiseSvg = `data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='1'/%3E%3C/svg%3E`;

    // Sync ref style with props when not interacting or initially
    useEffect(() => {
        if (ref.current) {
            ref.current.style.left = `${patch.x}px`;
            ref.current.style.top = `${patch.y}px`;
            ref.current.style.width = `${patch.width}px`;
            ref.current.style.height = `${patch.height}px`;
            ref.current.style.transform = `rotate(${patch.rotation}deg)`;

            // New Visual Properties
            ref.current.style.opacity = patch.opacity ?? 1;
            ref.current.style.mixBlendMode = patch.blendMode ?? 'normal';
            ref.current.style.filter = `brightness(${patch.brightness ?? 100}%) contrast(${patch.contrast ?? 100}%) blur(${patch.blur ?? 0}px)`;
        }
    }, [patch.x, patch.y, patch.width, patch.height, patch.rotation, patch.opacity, patch.blendMode, patch.brightness, patch.contrast, patch.blur, patch.noise]);

    return (
        <>
            <div
                ref={ref}
                onClick={onSelect}
                className={`absolute z-20 cursor-move bg-white group/patch ${isActive ? 'ring-2 ring-indigo-500' : ''}`}
                style={{
                    // These are now managed by useEffect and direct DOM manipulation
                }}
            >
                <img src={patch.image} className="w-full h-full object-cover select-none block" draggable={false} alt="Patch" />

                {/* Noise Overlay */}
                {(patch.noise > 0) && (
                    <div
                        className="absolute inset-0 pointer-events-none mix-blend-overlay"
                        style={{
                            backgroundImage: `url("${noiseSvg}")`,
                            opacity: (patch.noise || 0) / 100,
                            backgroundSize: '100px 100px'
                        }}
                    />
                )}
            </div>
            {isActive && (
                <Moveable
                    target={ref}
                    draggable={true}
                    resizable={true}
                    rotatable={true}
                    keepRatio={true}

                    /* DRAG */
                    onDragStart={() => {
                        tempState.current = { ...patch };
                    }}
                    onDrag={({ target, left, top }) => {
                        target.style.left = `${left}px`;
                        target.style.top = `${top}px`;
                        if (tempState.current) {
                            tempState.current.x = left;
                            tempState.current.y = top;
                        }
                    }}
                    onDragEnd={({ isDrag }) => {
                        if (isDrag && tempState.current) {
                            onUpdate({ x: tempState.current.x, y: tempState.current.y });
                            tempState.current = null;
                        }
                    }}

                    /* RESIZE */
                    onResizeStart={() => {
                        tempState.current = { ...patch };
                    }}
                    onResize={({ target, width, height, drag }) => {
                        target.style.width = `${width}px`;
                        target.style.height = `${height}px`;
                        target.style.left = `${drag.left}px`;
                        target.style.top = `${drag.top}px`;
                        if (tempState.current) {
                            tempState.current.width = width;
                            tempState.current.height = height;
                            tempState.current.x = drag.left;
                            tempState.current.y = drag.top;
                        }
                    }}
                    onResizeEnd={({ isDrag }) => {
                        if (isDrag && tempState.current) {
                            onUpdate({
                                width: tempState.current.width,
                                height: tempState.current.height,
                                x: tempState.current.x,
                                y: tempState.current.y
                            });
                            tempState.current = null;
                        }
                    }}

                    /* ROTATE */
                    onRotateStart={() => {
                        tempState.current = { ...patch };
                    }}
                    onRotate={({ target, rotate }) => {
                        target.style.transform = `rotate(${rotate}deg)`;
                        if (tempState.current) {
                            tempState.current.rotation = rotate;
                        }
                    }}
                    onRotateEnd={({ isDrag }) => {
                        if (isDrag && tempState.current) {
                            onUpdate({ rotation: tempState.current.rotation });
                            tempState.current = null;
                        }
                    }}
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

// Properties Panel Component
function PropertiesPanel({ patch, onUpdate }) {
    if (!patch) return null;

    const blendModes = [
        'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
        'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion'
    ];

    return (
        <div className="w-80 bg-[#1a1a1a] border-l border-white/10 flex flex-col h-full overflow-y-auto">
            <div className="p-4 border-b border-white/10">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">Properties</h2>
            </div>

            <div className="flex flex-col gap-6 p-4">
                {/* Transform */}
                <div className="space-y-3">
                    <h3 className="text-xs font-medium text-neutral-400">Layout</h3>
                    <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] text-neutral-500">X</label>
                            <input
                                type="number"
                                value={Math.round(patch.x)}
                                onChange={(e) => onUpdate({ x: Number(e.target.value) })}
                                className="bg-neutral-900 rounded p-1 text-xs border border-white/5 focus:border-indigo-500 outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] text-neutral-500">Y</label>
                            <input
                                type="number"
                                value={Math.round(patch.y)}
                                onChange={(e) => onUpdate({ y: Number(e.target.value) })}
                                className="bg-neutral-900 rounded p-1 text-xs border border-white/5 focus:border-indigo-500 outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] text-neutral-500">W</label>
                            <input
                                type="number"
                                value={Math.round(patch.width)}
                                onChange={(e) => onUpdate({ width: Number(e.target.value) })}
                                className="bg-neutral-900 rounded p-1 text-xs border border-white/5 focus:border-indigo-500 outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1">
                            <label className="text-[10px] text-neutral-500">H</label>
                            <input
                                type="number"
                                value={Math.round(patch.height)}
                                onChange={(e) => onUpdate({ height: Number(e.target.value) })}
                                className="bg-neutral-900 rounded p-1 text-xs border border-white/5 focus:border-indigo-500 outline-none"
                            />
                        </div>
                        <div className="flex flex-col gap-1 col-span-2">
                            <label className="text-[10px] text-neutral-500">Rotation (°)</label>
                            <input
                                type="number"
                                value={Math.round(patch.rotation)}
                                onChange={(e) => onUpdate({ rotation: Number(e.target.value) })}
                                className="bg-neutral-900 rounded p-1 text-xs border border-white/5 focus:border-indigo-500 outline-none"
                            />
                        </div>
                    </div>
                </div>

                {/* Blending */}
                <div className="space-y-3">
                    <h3 className="text-xs font-medium text-neutral-400">Layer</h3>

                    <div className="flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                            <label className="text-xs text-neutral-300">Opacity</label>
                            <span className="text-xs text-neutral-500">{Math.round((patch.opacity ?? 1) * 100)}%</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={patch.opacity ?? 1}
                            onChange={(e) => onUpdate({ opacity: Number(e.target.value) })}
                            className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                    </div>

                    <div className="flex flex-col gap-1">
                        <label className="text-xs text-neutral-300">Blend Mode</label>
                        <select
                            value={patch.blendMode ?? 'normal'}
                            onChange={(e) => onUpdate({ blendMode: e.target.value })}
                            className="bg-neutral-900 rounded p-1.5 text-xs border border-white/5 focus:border-indigo-500 outline-none"
                        >
                            {blendModes.map(mode => (
                                <option key={mode} value={mode}>{mode.charAt(0).toUpperCase() + mode.slice(1).replace('-', ' ')}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Effects */}
                <div className="space-y-3">
                    <h3 className="text-xs font-medium text-neutral-400">Effects</h3>

                    <div className="flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                            <label className="text-xs text-neutral-300">Brightness</label>
                            <span className="text-xs text-neutral-500">{patch.brightness ?? 100}%</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="200"
                            value={patch.brightness ?? 100}
                            onChange={(e) => onUpdate({ brightness: Number(e.target.value) })}
                            className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                    </div>

                    <div className="flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                            <label className="text-xs text-neutral-300">Contrast</label>
                            <span className="text-xs text-neutral-500">{patch.contrast ?? 100}%</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="200"
                            value={patch.contrast ?? 100}
                            onChange={(e) => onUpdate({ contrast: Number(e.target.value) })}
                            className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                    </div>

                    <div className="flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                            <label className="text-xs text-neutral-300">Blur</label>
                            <span className="text-xs text-neutral-500">{patch.blur ?? 0}px</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="20"
                            value={patch.blur ?? 0}
                            onChange={(e) => onUpdate({ blur: Number(e.target.value) })}
                            className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                    </div>

                    <div className="flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                            <label className="text-xs text-neutral-300">Noise</label>
                            <span className="text-xs text-neutral-500">{patch.noise ?? 0}%</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="100"
                            value={patch.noise ?? 0}
                            onChange={(e) => onUpdate({ noise: Number(e.target.value) })}
                            className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}