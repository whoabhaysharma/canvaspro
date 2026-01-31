"use client";

import { useState, useRef, useEffect } from "react";
import { Document, pdfjs } from "react-pdf";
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
} from "@dnd-kit/sortable";
import { Loader2, Upload } from "lucide-react";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

import PdfToolbar from "./pdf-viewer/PdfToolbar";
import SortablePage from "./pdf-viewer/SortablePage";
import Minimap from "./pdf-viewer/Minimap";
import usePdfExport from "./pdf-viewer/hooks/usePdfExport";
import PatchToolbar from "./pdf-viewer/PatchToolbar";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export default function PdfViewer() {
    const [file, setFile] = useState(null);
    const [numPages, setNumPages] = useState(null);
    const [pageOrder, setPageOrder] = useState([]); // Array of original page numbers

    // View State: x, y (translation), scale
    const [viewState, setViewState] = useState({ x: 0, y: 0, scale: 0.8 });
    const [debouncedScale, setDebouncedScale] = useState(0.8);

    // Debounce scale for high-res rendering
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedScale(viewState.scale);
        }, 300);

        return () => clearTimeout(timer);
    }, [viewState.scale]);

    // AI / Selection State

    const [activePatchId, setActivePatchId] = useState(null);

    const [patches, setPatches] = useState([]);

    const handlePatchUpdate = (patchId, updates) => {
        setPatches(prev => prev.map(p =>
            p.id === patchId ? { ...p, ...updates } : p
        ));
    };

    const activePatch = patches.find(p => p.id === activePatchId);


    const [pageDims, setPageDims] = useState({}); // { [pageNumber]: { width, height } }

    // Use Custom Hooks
    const { isExporting, handleExportPdf } = usePdfExport(file, pageOrder, pageDims, patches);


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
            setPatches([]);
            setActivePatchId(null);
            setPageOrder([]);
            setViewState({ x: 0, y: 0, scale: 0.8 });
            setDebouncedScale(0.8);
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




    // --- Canvas Panning & Zooming Logic ---
    const containerRef = useRef(null);
    const contentRef = useRef(null);
    const [isPanning, setIsPanning] = useState(false);
    const isSpacePressed = useRef(false);
    const lastMousePos = useRef({ x: 0, y: 0 });

    // Handle Spacebar for Panning
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.code === 'Space' && !e.repeat && !e.target.matches('input, textarea')) {
                isSpacePressed.current = true;
                document.body.style.cursor = 'grab';
            }
        };
        const handleKeyUp = (e) => {
            if (e.code === 'Space') {
                isSpacePressed.current = false;
                document.body.style.cursor = '';
                if (isPanning) setIsPanning(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [isPanning]);

    // Native Wheel Listener for Smooth Zooming
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const handleWheel = (e) => {
            e.preventDefault();

            if (e.ctrlKey || e.metaKey) {
                // Zoom
                const zoomSensitivity = 0.002;
                const delta = -e.deltaY * zoomSensitivity;

                setViewState(prev => {
                    const rect = container.getBoundingClientRect();
                    const mouseX = e.clientX - rect.left;
                    const mouseY = e.clientY - rect.top;

                    // Calculate new scale with clamping
                    const newScale = Math.min(Math.max(0.1, prev.scale + delta), 5); // 0.1x to 5x

                    // Calculate translation to keep mouse anchor point stable
                    // Formula: T_new = P_mouse - (P_mouse - T_old) * (Scale_new / Scale_old)
                    const scaleRatio = newScale / prev.scale;
                    const newX = mouseX - (mouseX - prev.x) * scaleRatio;
                    const newY = mouseY - (mouseY - prev.y) * scaleRatio;

                    return { x: newX, y: newY, scale: newScale };
                });
            } else {
                // Pan
                setViewState(prev => ({
                    ...prev,
                    x: prev.x - e.deltaX,
                    y: prev.y - e.deltaY
                }));
            }
        };

        container.addEventListener('wheel', handleWheel, { passive: false });
        return () => container.removeEventListener('wheel', handleWheel);
    }, []);

    const onPointerDown = (e) => {
        // Allow panning if Space is pressed OR Middle Mouse button
        const isMiddleClick = e.button === 1;
        if (isSpacePressed.current || isMiddleClick) {
            e.preventDefault();
            setIsPanning(true);
            lastMousePos.current = { x: e.clientX, y: e.clientY };
            document.body.style.cursor = 'grabbing';
        }
    };

    const onPointerMove = (e) => {
        if (!isPanning) return;
        e.preventDefault();

        const deltaX = e.clientX - lastMousePos.current.x;
        const deltaY = e.clientY - lastMousePos.current.y;

        lastMousePos.current = { x: e.clientX, y: e.clientY };

        setViewState(prev => ({
            ...prev,
            x: prev.x + deltaX,
            y: prev.y + deltaY
        }));
    };

    const onPointerUp = () => {
        if (isPanning) {
            setIsPanning(false);
            document.body.style.cursor = isSpacePressed.current ? 'grab' : '';
        }
    };

    // Global Pointer Move/Up listeners to handle dragging outside container
    useEffect(() => {
        window.addEventListener('pointermove', onPointerMove, { passive: false });
        window.addEventListener('pointerup', onPointerUp);
        return () => {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
        };
    }, [isPanning]);


    return (
        <div className="fixed inset-0 h-full w-full bg-neutral-950 flex flex-col overflow-hidden">
            <PdfToolbar
                file={file}
                viewState={viewState}
                setViewState={setViewState}
                isExporting={isExporting}
                handleExportPdf={handleExportPdf}
                setFile={setFile}
            />

            {/* Main Area */}
            {/* Main Content Area (Split View) */}
            <div className="flex flex-row flex-1 overflow-hidden relative">

                {/* PDF Canvas Area */}
                <div
                    ref={containerRef}
                    className="flex-1 bg-neutral-900/50 overflow-hidden relative outline-none"
                    onPointerDown={onPointerDown}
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
                        <div
                            ref={contentRef}
                            className="min-h-full flex flex-col items-center pt-8 pb-32 origin-top-left will-change-transform"
                            style={{
                                transform: `translate(${viewState.x}px, ${viewState.y}px) scale(${viewState.scale})`,
                                transformOrigin: '0 0',
                                width: 'max-content',
                                height: '100%'
                            }}
                        >
                            <Document
                                file={file}
                                onLoadSuccess={onDocumentLoadSuccess}
                                className="w-max flex flex-row"
                                loading={
                                    <div className="flex flex-col items-center gap-4 mt-20">
                                        <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                                        <div className="text-neutral-400 font-mono text-sm animate-pulse">Loading PDF...</div>
                                    </div>
                                }
                                error={
                                    <div className="text-red-400 font-mono mt-20 bg-red-500/10 px-6 py-4 px-4 rounded-xl border border-red-500/20">
                                        Failed to load PDF
                                    </div>
                                }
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
                                        <div className="flex flex-row gap-8 flex-nowrap">
                                            {pageOrder.map((pageNum) => {
                                                return (
                                                    <SortablePage
                                                        key={pageNum}
                                                        pageNumber={pageNum}
                                                        scale={viewState.scale}
                                                        renderScale={debouncedScale}
                                                        patches={patches}
                                                        onPatchDelete={(id) => setPatches(p => p.filter(pt => pt.id !== id))}
                                                        onPatchUpdate={handlePatchUpdate}
                                                        onLoadSuccess={(page, width, height) => {
                                                            setPageDims(prev => ({
                                                                ...prev,
                                                                [pageNum]: { width, height, pdfWidth: width, pdfHeight: height }
                                                            }));
                                                        }}
                                                        pageDims={pageDims}
                                                        activePatchId={activePatchId}
                                                        onPatchSelect={setActivePatchId}
                                                    />
                                                );
                                            })}
                                        </div>
                                    </SortableContext>
                                    <DragOverlay dropAnimation={null}>
                                        {/* Empty */}
                                    </DragOverlay>
                                </DndContext>
                            </Document>
                        </div>
                    )}
                </div>

                {/* Sidebar Panel - Only visible when Active Patch exists (or always visible but empty content?) 
                    User said "showing whenever we select any generated image", implying it might hide otherwise.
                    Or better, let's keep it conditional or slide in.
                    For now, if activePatch is null, PatchToolbar returns null (inside component) or we condition it here.
                    The component itself returns null if !activePatch.
                    However, if it returns null, flex layout collapses.
                    Ideally we want a transition.
                    Let's assume the user is okay with it appearing/disappearing.
                */}
                <PatchToolbar
                    activePatch={activePatch}
                    onUpdate={handlePatchUpdate}
                    onClose={() => setActivePatchId(null)}
                />

                {/* Minimap - Overlaid on PDF Canvas Area (absolute) */}
                {file && pageOrder.length > 0 && (
                    <Minimap
                        containerRef={containerRef}
                        viewState={viewState}
                        pageOrder={pageOrder}
                        pageDims={pageDims}
                        onNavigate={(newPos) => setViewState(prev => ({ ...prev, ...newPos }))}
                    />
                )}
            </div>


        </div>
    );
}

