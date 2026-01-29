"use client";

import { useState, useRef, useEffect } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { functions } from "@/lib/firebase";
import { httpsCallable } from "firebase/functions";
import { PDFDocument, degrees } from "pdf-lib";
import {
    DndContext,
    closestCenter,
    pointerWithin,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragOverlay,
} from "@dnd-kit/core";
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    horizontalListSortingStrategy,
    useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
    ZoomIn,
    ZoomOut,
    MousePointer2,
    Wand2,
    Download,
    Upload,
    X,
    Loader2,
    Maximize2,
    GripVertical,
    Trash2
} from "lucide-react";
import Moveable from "react-moveable";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

// --- Moveable Patch Component ---
function MoveablePatch({ patch, renderScale, scale, onUpdate, onDelete }) {
    const targetRef = useRef(null);
    const moveableRef = useRef(null);
    const [isSelected, setIsSelected] = useState(false);
    const [dragState, setDragState] = useState({ x: 0, y: 0, rotation: 0 });

    return (
        <>
            <div
                ref={targetRef}
                className="absolute z-10 group/patch cursor-move"
                style={{
                    left: patch.x * renderScale,
                    top: patch.y * renderScale,
                    width: patch.width * renderScale,
                    height: patch.height * renderScale,
                    transform: `translate(${dragState.x}px, ${dragState.y}px) rotate(${(patch.rotation || 0) + dragState.rotation}deg)`,
                    transformOrigin: 'center center',
                }}
                onClick={() => setIsSelected(true)}
            >
                <img src={patch.image} className="w-full h-full object-cover pointer-events-none" draggable={false} />
                <button
                    onClick={(e) => { e.stopPropagation(); onDelete(patch.id); }}
                    className="absolute -top-2 -right-2 p-1 bg-red-500 rounded-full text-white opacity-0 group-hover/patch:opacity-100 transition-opacity shadow-sm hover:scale-110 cursor-pointer z-20"
                    style={{
                        transform: `scale(${1 / scale})`,
                        transformOrigin: 'center center'
                    }}
                >
                    <Trash2 size={10} />
                </button>
            </div>

            {isSelected && (
                <Moveable
                    ref={moveableRef}
                    target={targetRef}
                    draggable={true}
                    rotatable={true}
                    origin={false}
                    zoom={1 / scale}
                    onDrag={({ translate }) => {
                        setDragState(prev => ({ ...prev, x: translate[0], y: translate[1] }));
                    }}
                    onDragEnd={({ translate }) => {
                        const deltaX = translate[0] / renderScale;
                        const deltaY = translate[1] / renderScale;
                        onUpdate(patch.id, {
                            x: patch.x + deltaX,
                            y: patch.y + deltaY
                        });
                        setDragState(prev => ({ ...prev, x: 0, y: 0 }));
                    }}
                    onRotate={({ rotate }) => {
                        setDragState(prev => ({ ...prev, rotation: rotate }));
                    }}
                    onRotateEnd={({ rotate }) => {
                        onUpdate(patch.id, { rotation: (patch.rotation || 0) + rotate });
                        setDragState(prev => ({ ...prev, rotation: 0 }));
                    }}
                    onClickOutside={() => setIsSelected(false)}
                />
            )}
        </>
    );
}

// --- Minimap Navigator Component ---
function Minimap({ containerRef, viewState, pageOrder, pageDims, onNavigate }) {
    const [isHovered, setIsHovered] = useState(false);
    const minimapRef = useRef(null);

    // Calculate minimap dimensions
    const minimapWidth = 200;
    const minimapHeight = 150;
    const padding = 10;

    // Calculate total content bounds
    const totalWidth = pageOrder.reduce((sum, pageNum) => {
        const dims = pageDims[pageNum];
        return sum + (dims?.width || 600);
    }, 0) + (pageOrder.length - 1) * 32; // Add gaps

    const maxHeight = Math.max(...pageOrder.map(pageNum => pageDims[pageNum]?.height || 800));

    // Scale factor for minimap
    const scale = Math.min(
        (minimapWidth - padding * 2) / totalWidth,
        (minimapHeight - padding * 2) / maxHeight
    );

    // Calculate viewport rectangle in minimap space
    const getViewportRect = () => {
        if (!containerRef.current) return null;

        const containerRect = containerRef.current.getBoundingClientRect();
        const contentWidth = totalWidth * viewState.scale;
        const contentHeight = maxHeight * viewState.scale;

        // Viewport in content space
        const viewportX = -viewState.x / viewState.scale;
        const viewportY = -viewState.y / viewState.scale;
        const viewportWidth = containerRect.width / viewState.scale;
        const viewportHeight = containerRect.height / viewState.scale;

        // Convert to minimap space
        return {
            x: padding + viewportX * scale,
            y: padding + viewportY * scale,
            width: viewportWidth * scale,
            height: viewportHeight * scale
        };
    };

    const handleMinimapClick = (e) => {
        if (!minimapRef.current || !containerRef.current) return;

        const rect = minimapRef.current.getBoundingClientRect();
        const clickX = e.clientX - rect.left - padding;
        const clickY = e.clientY - rect.top - padding;

        // Convert from minimap space to content space
        const contentX = clickX / scale;
        const contentY = clickY / scale;

        // Calculate new view position to center on click
        const containerRect = containerRef.current.getBoundingClientRect();
        const newX = -(contentX * viewState.scale - containerRect.width / 2);
        const newY = -(contentY * viewState.scale - containerRect.height / 2);

        onNavigate({ x: newX, y: newY });
    };

    const viewportRect = getViewportRect();

    return (
        <div
            ref={minimapRef}
            className="fixed bottom-4 right-4 bg-neutral-900/90 border border-white/10 rounded-lg shadow-2xl backdrop-blur-md transition-opacity z-50"
            style={{
                width: minimapWidth,
                height: minimapHeight,
                opacity: isHovered ? 1 : 0.7
            }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            {/* Reset button */}
            <button
                onClick={(e) => {
                    e.stopPropagation();
                    onNavigate({ x: 0, y: 0 });
                }}
                className="absolute top-1 right-1 p-1 bg-neutral-800 hover:bg-neutral-700 rounded text-neutral-400 hover:text-white transition-colors z-10"
                title="Reset view"
            >
                <Maximize2 size={12} />
            </button>

            {/* Pages thumbnails */}
            <svg width={minimapWidth} height={minimapHeight} className="cursor-pointer" onClick={handleMinimapClick}>
                {pageOrder.map((pageNum, index) => {
                    const dims = pageDims[pageNum] || { width: 600, height: 800 };
                    const xOffset = pageOrder.slice(0, index).reduce((sum, pNum) => {
                        const pDims = pageDims[pNum] || { width: 600, height: 800 };
                        return sum + pDims.width + 32;
                    }, 0);

                    return (
                        <rect
                            key={pageNum}
                            x={padding + xOffset * scale}
                            y={padding}
                            width={dims.width * scale}
                            height={dims.height * scale}
                            fill="white"
                            opacity={0.3}
                            stroke="#6366f1"
                            strokeWidth={1}
                        />
                    );
                })}

                {/* Viewport indicator */}
                {viewportRect && (
                    <rect
                        x={viewportRect.x}
                        y={viewportRect.y}
                        width={viewportRect.width}
                        height={viewportRect.height}
                        fill="none"
                        stroke="#6366f1"
                        strokeWidth={2}
                        opacity={0.8}
                    />
                )}
            </svg>
        </div>
    );
}

// --- Sortable Page Component ---
function SortablePage({
    pageNumber,
    scale,
    forceRenderScale,
    isSelectionMode,
    selection,
    onSelectionStart,
    onSelectionMove,
    onSelectionEnd,
    patches,
    onPatchDelete,
    onPatchUpdate,
    onLoadSuccess,
    pageDims,
    // Prompt props
    showPromptInput,
    prompt,
    setPrompt,
    handleGenerate,
    setShowPromptInput,
    setSelection
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({
        id: pageNumber,
        disabled: isSelectionMode,
    });

    // Compensate for parent scale transform
    const compensatedTransform = transform ? {
        ...transform,
        x: transform.x / scale,
        y: transform.y / scale,
        scaleX: transform.scaleX || 1,
        scaleY: transform.scaleY || 1,
    } : null;

    const style = {
        transform: CSS.Transform.toString(compensatedTransform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 50 : 1,
    };

    const pageRef = useRef(null);

    const handleMouseDown = (e) => {
        if (!isSelectionMode) return;
        e.stopPropagation();
        e.preventDefault();
        if (!pageRef.current) return;
        const rect = pageRef.current.getBoundingClientRect();
        // Capture x/y relative to the Logic Scale (passed as `scale` prop)
        // If Parent is transformed 2x, `rect` is 2x. `clientX` is 2x.
        // We divide by `scale` (which should be viewState.scale=2).
        // Result is 1x Logic Units.
        const x = (e.clientX - rect.left) / scale;
        const y = (e.clientY - rect.top) / scale;
        onSelectionStart(pageNumber, x, y);
    };

    const handleMouseMove = (e) => {
        if (!isSelectionMode) return;
        if (!pageRef.current) return;
        const rect = pageRef.current.getBoundingClientRect();
        const x = (e.clientX - rect.left) / scale;
        const y = (e.clientY - rect.top) / scale;
        onSelectionMove(x, y);
    };

    // Does this page have the active selection?
    const hasSelection = selection && selection.page === pageNumber;

    // Decouple rendering scale from logic scale
    const renderScale = forceRenderScale !== undefined ? forceRenderScale : scale;

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="relative flex flex-col items-center gap-3 group shrink-0 pb-12"
        >
            {!isSelectionMode && (
                <div
                    {...attributes}
                    {...listeners}
                    className="absolute -top-4 left-1/2 -translate-x-1/2 p-2 bg-neutral-800 rounded-lg cursor-grab active:cursor-grabbing text-neutral-400 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity z-30 shadow-lg border border-white/10"
                    style={{
                        transform: `translateX(-50%) scale(${1 / scale})`,
                        transformOrigin: 'center top'
                    }}
                >
                    <GripVertical size={16} />
                </div>
            )}

            <div
                className="relative shadow-2xl bg-white select-none"
                ref={pageRef}
                onPointerDown={handleMouseDown}
                onPointerMove={handleMouseMove}
                onPointerUp={onSelectionEnd}
                style={{
                    width: `${(pageDims[pageNumber]?.width || 600)}px`,
                    height: `${(pageDims[pageNumber]?.height || 800)}px`,
                    imageRendering: 'crisp-edges',
                }}
            >
                <Page
                    pageNumber={pageNumber}
                    scale={renderScale} // Use Render Scale
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                    onLoadSuccess={(page) => {
                        // Get PDF's native dimensions at scale 1
                        const viewport = page.getViewport({ scale: 1 });
                        onLoadSuccess(page, viewport.width, viewport.height);
                    }}
                    canvasProps={{
                        style: {
                            width: '100%',
                            height: '100%',
                            imageRendering: 'crisp-edges',
                        }
                    }}
                />


                {patches.filter(p => p.page === pageNumber).map(patch => (
                    <MoveablePatch
                        key={patch.id}
                        patch={patch}
                        renderScale={renderScale}
                        scale={scale}
                        onUpdate={onPatchUpdate}
                        onDelete={onPatchDelete}
                    />
                ))}

                {hasSelection && (
                    <div
                        className="absolute border-2 border-indigo-500 bg-indigo-500/10 pointer-events-none z-20"
                        style={{
                            left: selection.x * renderScale, // Use Render Scale
                            top: selection.y * renderScale,
                            width: selection.width * renderScale,
                            height: selection.height * renderScale,
                        }}
                    />
                )}
            </div>

            <div
                className="text-xs font-medium text-neutral-500 font-mono bg-neutral-900/50 px-2 py-1 rounded"
                style={{
                    transform: `scale(${1 / scale})`,
                    transformOrigin: 'center top'
                }}
            >
                Page {pageNumber}
            </div>

            {/* Prompt Input - Rendered relative to this page if it has the selection */}
            {hasSelection && showPromptInput && (
                <div
                    className="absolute z-50 w-72 bg-neutral-900 border border-white/10 rounded-xl p-4 shadow-2xl flex flex-col gap-3 backdrop-blur-md"
                    style={{
                        top: (selection.y + selection.height) * renderScale + (20 / scale),
                        left: Math.max(0, Math.min(selection.x * renderScale, (pageRef.current?.clientWidth || 300) - (280 / scale))),
                        transform: `scale(${1 / scale})`,
                        transformOrigin: 'top left'
                    }}
                    onMouseDown={e => e.stopPropagation()}
                >
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-400">
                        <Wand2 size={12} />
                        <span>Generate Patch</span>
                    </div>
                    <textarea
                        autoFocus
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Describe changes..."
                        className="bg-black/50 border border-white/10 rounded-lg p-3 text-sm text-white resize-none h-20 focus:outline-none focus:border-indigo-500 placeholder:text-neutral-600"
                        onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), handleGenerate())}
                    />
                    <div className="flex justify-end gap-2">
                        <button onClick={() => { setSelection(null); setShowPromptInput(false); }} className="text-xs text-neutral-400 hover:text-white px-3 py-1.5 rounded-lg hover:bg-white/5 transition-colors">Cancel</button>
                        <button onClick={handleGenerate} className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-bold transition-all">Generate</button>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function PdfViewer() {
    const [file, setFile] = useState(null);
    const [numPages, setNumPages] = useState(null);
    const [pageOrder, setPageOrder] = useState([]); // Array of original page numbers

    // View State: x, y (translation), scale
    const [viewState, setViewState] = useState({ x: 0, y: 0, scale: 0.8 });

    // AI / Selection State
    const [isSelectionMode, setIsSelectionMode] = useState(false);
    const [selection, setSelection] = useState(null); // { page, startX, startY, x, y, width, height }
    const [isDrawing, setIsDrawing] = useState(false);

    const [patches, setPatches] = useState([]);

    const handlePatchUpdate = (patchId, updates) => {
        setPatches(prev => prev.map(p =>
            p.id === patchId ? { ...p, ...updates } : p
        ));
    };

    // AI Generation
    const [isGenerating, setIsGenerating] = useState(false);
    const [showPromptInput, setShowPromptInput] = useState(false);
    const [prompt, setPrompt] = useState("");
    const [isExporting, setIsExporting] = useState(false);
    const [pageDims, setPageDims] = useState({}); // { [pageNumber]: { width, height } }

    // Drag and Drop Sensors
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 8, // Avoid accidental drags
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const onFileChange = (event) => {
        const { files } = event.target;
        if (files && files[0]) {
            setFile(files[0]);
            setSelection(null);
            setPatches([]);
            setShowPromptInput(false);
            setPageOrder([]);
            setViewState({ x: 0, y: 0, scale: 0.8 });
        }
    };

    const onDocumentLoadSuccess = ({ numPages }) => {
        setNumPages(numPages);
        // Initialize order: [1, 2, 3, ... numPages]
        setPageOrder(Array.from({ length: numPages }, (_, i) => i + 1));
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (active.id !== over?.id) {
            setPageOrder((items) => {
                const oldIndex = items.indexOf(active.id);
                const newIndex = items.indexOf(over.id);
                return arrayMove(items, oldIndex, newIndex);
            });
        }
    };

    const onPageLoad = (pageNum, width, height, originalWidth, originalHeight) => {
        setPageDims(prev => ({
            ...prev,
            [pageNum]: {
                width,
                height,
                pdfWidth: originalWidth,
                pdfHeight: originalHeight
            }
        }));
    };

    // --- Selection Handlers ---
    const handleSelectionStart = (page, x, y) => {
        setIsDrawing(true);
        setSelection({
            page,
            startX: x,
            startY: y,
            x,
            y,
            width: 0,
            height: 0
        });
        setShowPromptInput(false);
    };

    const handleSelectionMove = (currentX, currentY) => {
        if (!isDrawing || !selection) return;

        const width = currentX - selection.startX;
        const height = currentY - selection.startY;

        setSelection(prev => ({
            ...prev,
            x: width > 0 ? prev.startX : currentX,
            y: height > 0 ? prev.startY : currentY,
            width: Math.abs(width),
            height: Math.abs(height)
        }));
    };

    const handleSelectionEnd = () => {
        if (isDrawing) {
            setIsDrawing(false);
            if (selection && (selection.width < 10 || selection.height < 10)) {
                setSelection(null);
            } else if (selection) {
                setShowPromptInput(true);
            }
        }
    };

    // --- Canvas Panning & Zooming Logic ---
    const containerRef = useRef(null);
    const [isPanning, setIsPanning] = useState(false);
    const lastMousePos = useRef({ x: 0, y: 0 });

    const handleWheel = (e) => {
        if (e.ctrlKey || e.metaKey) {
            // Zoom to cursor
            e.preventDefault();
            if (!containerRef.current) return;

            const rect = containerRef.current.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            const zoomSensitivity = 0.001;
            const delta = -e.deltaY * zoomSensitivity;
            const oldScale = viewState.scale;
            const newScale = Math.min(Math.max(0.1, oldScale + delta), 5); // 0.1x to 5x

            // T_new = P_s - (P_s - T_old) * (s_new / s_old)
            // (mouseX - viewState.x) is the distance from current origin to mouse.
            // We scale that distance by (newScale / oldScale).
            // Then calculate new origin based on mouse and new distance.
            const newX = mouseX - (mouseX - viewState.x) * (newScale / oldScale);
            const newY = mouseY - (mouseY - viewState.y) * (newScale / oldScale);

            setViewState({ x: newX, y: newY, scale: newScale });
        } else {
            // Pan
            setViewState(prev => ({
                ...prev,
                x: prev.x - e.deltaX,
                y: prev.y - e.deltaY
            }));
        }
    };

    const handleCanvasMouseDown = (e) => {
        if (
            isSelectionMode ||
            e.target.closest('button') ||
            e.target.closest('.group\\/patch') ||
            e.target.closest('[role="button"]')
        ) return;

        setIsPanning(true);
        lastMousePos.current = { x: e.clientX, y: e.clientY };
    };

    const handleCanvasMouseMove = (e) => {
        if (!isPanning) return;

        const deltaX = e.clientX - lastMousePos.current.x;
        const deltaY = e.clientY - lastMousePos.current.y;

        lastMousePos.current = { x: e.clientX, y: e.clientY };

        setViewState(prev => ({
            ...prev,
            x: prev.x + deltaX,
            y: prev.y + deltaY
        }));
    };

    const handleCanvasMouseUp = () => {
        setIsPanning(false);
    };

    // Attach global listeners for pan end
    useEffect(() => {
        if (isPanning) {
            window.addEventListener('pointerup', handleCanvasMouseUp);
            window.addEventListener('pointermove', handleCanvasMouseMove);
        }
        return () => {
            window.removeEventListener('pointerup', handleCanvasMouseUp);
            window.removeEventListener('pointermove', handleCanvasMouseMove);
        };
    }, [isPanning]);


    // --- AI Generation Logic ---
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

            // Logic for HighDPI Canvas Cutout:
            // selection.x is logic units (Render Scale 1).
            // pageRect.width is visual screen units (Render Scale 1 * ViewState Scale).
            // canvas.width is internal high-res pixels.

            // We want to map Selection (Logic) -> Canvas (Pixels).

            // visualScale = viewState.scale.
            // logicWidth = pageRect.width / visualScale.

            // The canvas ratio is `canvas.width / logicWidth`.
            // Wait.
            // Actually, `selection.x` is Logic Units.
            // We want `srcX` in Canvas Pixels.

            // `canvas.width` corresponds to `logicWidth` (the size of the page at scale 1).
            // Wait. `react-pdf` renders at `scale=1` (because we passed forceRenderScale=1).
            // So `canvas.width` IS the Logic Width (times devicePixelRatio usually).

            // So simpler:
            // `ratio = canvas.width / (pageWidthAtScale1)`.
            // But `pageRect.width` is `pageWidthAtScale1 * viewState.scale`.

            // So `pageWidthAtScale1 = pageRect.width / viewState.scale`.

            // `ratio = canvas.width / (pageRect.width / viewState.scale)`.

            // `srcX = selection.x * ratio`.

            const ratioX = canvas.width / (pageRect.width / viewState.scale);
            const ratioY = canvas.height / (pageRect.height / viewState.scale);

            const srcX = selection.x * ratioX;
            const srcY = selection.y * ratioY;
            const srcW = selection.width * ratioX;
            const srcH = selection.height * ratioY;

            // Calculate optimal resolution multiplier based on PDF's native resolution
            // This ensures generated images match the PDF's actual quality
            const dims = pageDims[selection.page];
            if (!dims || !dims.pdfWidth) {
                throw new Error("Page dimensions not available");
            }

            // Calculate how much larger the PDF is compared to our canvas rendering
            // This gives us the exact multiplier needed to match PDF quality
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

    const handleExportPdfCorrected = async () => {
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
                    const pngImage = await finalPdf.embedPng(patch.image);
                    const x = (patch.x / domWidth) * pdfWidth;
                    const w = (patch.width / domWidth) * pdfWidth;
                    const h = (patch.height / domHeight) * pdfHeight;
                    const y = pdfHeight - ((patch.y / domHeight) * pdfHeight) - ((patch.height / domHeight) * pdfHeight);

                    // Calculate center point for rotation
                    const centerX = x + w / 2;
                    const centerY = y + h / 2;

                    page.drawImage(pngImage, {
                        x,
                        y,
                        width: w,
                        height: h,
                        rotate: degrees(patch.rotation || 0),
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

    return (
        <div className="fixed inset-0 h-full w-full bg-neutral-950 flex flex-col overflow-hidden">
            {/* Toolbar */}
            <div className="h-14 bg-neutral-900 border-b border-white/5 flex items-center justify-between px-4 shrink-0 z-50">
                <div className="flex items-center gap-3">
                    <span className="font-bold text-white">Vakeel<span className="text-indigo-400">.ai</span></span>
                    {file && <span className="text-sm text-neutral-500 pl-3 border-l border-white/10">{file.name}</span>}
                </div>

                {file && (
                    <div className="flex items-center gap-4">
                        <div className="flex items-center bg-neutral-800 rounded-lg p-1 gap-1">
                            <button onClick={() => setViewState(s => ({ ...s, scale: Math.max(0.1, s.scale - 0.1) }))} className="p-1.5 hover:bg-neutral-700 rounded text-neutral-400">
                                <ZoomOut size={16} />
                            </button>
                            <span className="text-xs font-mono w-12 text-center text-neutral-300">{Math.round(viewState.scale * 100)}%</span>
                            <button onClick={() => setViewState(s => ({ ...s, scale: Math.min(5, s.scale + 0.1) }))} className="p-1.5 hover:bg-neutral-700 rounded text-neutral-400">
                                <ZoomIn size={16} />
                            </button>
                        </div>

                        <div className="h-4 w-px bg-white/10" />

                        <button
                            onClick={() => { setIsSelectionMode(!isSelectionMode); setSelection(null); }}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${isSelectionMode ? 'bg-indigo-600 text-white' : 'bg-neutral-800 text-neutral-400 hover:text-white'}`}
                        >
                            <MousePointer2 size={14} />
                            {isSelectionMode ? 'Selection Mode' : 'Select'}
                        </button>

                        <button
                            onClick={handleExportPdfCorrected}
                            disabled={isExporting}
                            className="bg-white text-black px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-neutral-200 flex items-center gap-2"
                        >
                            {isExporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                            Export
                        </button>

                        <button onClick={() => setFile(null)} className="p-1.5 hover:bg-red-500/10 text-neutral-500 hover:text-red-400 rounded-lg">
                            <X size={16} />
                        </button>
                    </div>
                )}
            </div>

            {/* Main Area */}
            {/* Overflow Hidden Container */}
            <div
                ref={containerRef}
                className={`flex-1 bg-neutral-900/50 overflow-hidden relative ${isPanning ? 'cursor-grabbing' : isSelectionMode ? 'cursor-crosshair' : 'cursor-grab'}`}
                onPointerDown={handleCanvasMouseDown}
                onWheel={handleWheel}
            >
                {!file ? (
                    <div className="h-full flex items-center justify-center">
                        <label className="flex flex-col items-center justify-center w-[400px] h-64 border border-dashed border-neutral-700 rounded-2xl hover:border-indigo-500 hover:bg-white/5 transition-all cursor-pointer group">
                            <input type="file" className="hidden" accept=".pdf" onChange={onFileChange} />
                            <div className="p-4 bg-neutral-800 rounded-full mb-4 group-hover:scale-110 transition-transform">
                                <Upload size={24} className="text-neutral-400 group-hover:text-indigo-400" />
                            </div>
                            <span className="text-neutral-300 font-medium">Upload PDF</span>
                        </label>
                    </div>
                ) : (
                    <Document
                        file={file}
                        onLoadSuccess={onDocumentLoadSuccess}
                        className="h-full w-full"
                        loading={
                            <div className="flex items-center justify-center h-full text-white">
                                <Loader2 className="animate-spin mr-2" /> Loading PDF...
                            </div>
                        }
                    >
                        {/* Transformed Inner Container */}
                        <div
                            className="absolute origin-top-left transition-transform duration-75 ease-out min-w-max h-full flex items-center p-20"
                            style={{
                                transform: `translate(${viewState.x}px, ${viewState.y}px) scale(${viewState.scale})`
                            }}
                        >
                            <DndContext
                                sensors={sensors}
                                collisionDetection={pointerWithin}
                                onDragEnd={handleDragEnd}
                            >
                                <SortableContext
                                    items={pageOrder}
                                    strategy={horizontalListSortingStrategy}
                                >
                                    <div className="flex flex-row gap-8">
                                        {pageOrder.map((pageNum) => {
                                            // Calculate optimal render scale based on PDF's native resolution
                                            const dims = pageDims[pageNum];
                                            const renderScale = dims?.pdfWidth && dims?.width
                                                ? dims.pdfWidth / dims.width
                                                : 1;

                                            return (
                                                <SortablePage
                                                    key={pageNum}
                                                    pageNumber={pageNum}
                                                    scale={viewState.scale}
                                                    forceRenderScale={renderScale}
                                                    isSelectionMode={isSelectionMode}
                                                    selection={selection}
                                                    onSelectionStart={handleSelectionStart}
                                                    onSelectionMove={handleSelectionMove}
                                                    onSelectionEnd={handleSelectionEnd}
                                                    patches={patches}
                                                    onPatchDelete={(id) => setPatches(p => p.filter(pt => pt.id !== id))}
                                                    onPatchUpdate={handlePatchUpdate}
                                                    pageDims={pageDims}
                                                    onLoadSuccess={(page, pdfWidth, pdfHeight) => onPageLoad(pageNum, page.width, page.height, pdfWidth, pdfHeight)}
                                                    showPromptInput={showPromptInput}
                                                    prompt={prompt}
                                                    setPrompt={setPrompt}
                                                    handleGenerate={handleGenerate}
                                                    setShowPromptInput={setShowPromptInput}
                                                    setSelection={setSelection}
                                                />
                                            );
                                        })}
                                    </div>
                                </SortableContext>
                                <DragOverlay
                                    dropAnimation={null}
                                    style={{
                                        transform: `scale(${viewState.scale})`,
                                        transformOrigin: 'top left'
                                    }}
                                >
                                    {/* Empty - we rely on the original element's visual feedback */}
                                </DragOverlay>
                            </DndContext>
                        </div>
                    </Document>
                )}
            </div>

            {/* Minimap Navigator */}
            {file && pageOrder.length > 0 && (
                <Minimap
                    containerRef={containerRef}
                    viewState={viewState}
                    pageOrder={pageOrder}
                    pageDims={pageDims}
                    onNavigate={(newPos) => setViewState(prev => ({ ...prev, ...newPos }))}
                />
            )}

            {isGenerating && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-md">
                    <div className="flex flex-col items-center gap-4 text-white bg-neutral-900/90 p-8 rounded-2xl border border-white/10 shadow-2xl">
                        <Loader2 size={48} className="animate-spin text-indigo-500" />
                        <span className="font-semibold tracking-wide text-lg">AI is creating...</span>
                    </div>
                </div>
            )}
        </div>
    );
}
