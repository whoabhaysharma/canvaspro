"use client";

import { useState, useRef, useEffect } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { Stage, Layer, Image as KonvaImage, Transformer, Rect, Group } from 'react-konva';
import Konva from 'konva';
import useImage from 'use-image';
import { ZoomIn, ZoomOut, Scan, Upload, Loader2, Send, Hand, MousePointer2 } from "lucide-react";
import { httpsCallable } from "firebase/functions";
import { functions } from "@/lib/firebase";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

// Helper component for loading images in Konva
const URLImage = ({ patch, isSelected, onSelect, onChange }) => {
    const [image] = useImage(patch.image);
    const shapeRef = useRef();

    useEffect(() => {
        if (isSelected && shapeRef.current) {
            // We need to attach transformer manually if we were lifting state up, 
            // but here we are using a shared transformer in the parent.
        }
    }, [isSelected]);

    // Apply filters
    useEffect(() => {
        if (shapeRef.current) {
            shapeRef.current.cache(); // Required for filters
            shapeRef.current.getLayer().batchDraw(); // Update layer
        }
    }, [patch.brightness, patch.contrast, patch.blur, patch.blendMode, image]);

    return (
        <KonvaImage
            ref={shapeRef}
            image={image}
            x={patch.x}
            y={patch.y}
            width={patch.width}
            height={patch.height}
            rotation={patch.rotation}
            draggable
            name={`patch-${patch.id}`}
            onClick={onSelect}
            onTap={onSelect}

            // Visual Properties
            opacity={patch.opacity ?? 1}
            globalCompositeOperation={patch.blendMode ?? 'normal'}
            filters={[Konva.Filters.Brighten, Konva.Filters.Contrast, Konva.Filters.Blur]}
            brightness={(patch.brightness - 100) / 100} // Konva takes -1 to 1
            contrast={(patch.contrast - 100) / 100} // Konva takes -100 to 100 usually, but let's check docs. 
            // Konva Contrast: -100 to 100 generally. Standard is 0. 
            // Our slider is 0-200, default 100. So (val - 100).
            blurRadius={patch.blur ?? 0}

            onDragEnd={(e) => {
                onChange({
                    x: e.target.x(),
                    y: e.target.y(),
                });
            }}
            onTransformEnd={(e) => {
                const node = shapeRef.current;
                const scaleX = node.scaleX();
                const scaleY = node.scaleY();

                // reset scale to 1 and update width/height
                node.scaleX(1);
                node.scaleY(1);

                onChange({
                    x: node.x(),
                    y: node.y(),
                    width: Math.max(5, node.width() * scaleX),
                    height: Math.max(5, node.height() * scaleY),
                    rotation: node.rotation(),
                });
            }}
        />
    );
};

export default function CanvasPdfEditor() {
    const [file, setFile] = useState(null);
    const [numPages, setNumPages] = useState(0);
    const [pageCanvases, setPageCanvases] = useState({}); // Stores rendered PDF canvases { pageNum: canvas }

    // Stage State
    const [stage, setStage] = useState({ scale: 0.8, x: 100, y: 100 });
    const [stageSize, setStageSize] = useState({ width: 0, height: 0 });

    const [patches, setPatches] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [tool, setTool] = useState('select'); // 'select', 'hand', 'area-select'

    // Selection Rect State
    const [selectionRect, setSelectionRect] = useState(null); // { x, y, width, height }
    const isSelecting = useRef(false);

    // AI Generation
    const [pendingSelection, setPendingSelection] = useState(null);
    const [isGenerating, setIsGenerating] = useState(false);

    const stageRef = useRef(null);
    const transformerRef = useRef(null);

    // Resize handling
    useEffect(() => {
        const checkSize = () => {
            setStageSize({
                width: window.innerWidth,
                height: window.innerHeight - 64 // Toolbar height
            });
        };
        checkSize();
        window.addEventListener('resize', checkSize);
        return () => window.removeEventListener('resize', checkSize);
    }, []);

    // Transformer Logic
    useEffect(() => {
        if (selectedId && transformerRef.current) {
            const stage = transformerRef.current.getStage();
            const selectedNode = stage.findOne('.' + `patch-${selectedId}`); // We used name prop
            // Actually simpler to find by ref if we had it, but name works great.
            // Wait, we generate a name property "patch-{id}"
            // But finOne selector is usually '.name' or '#id' or 'tag'. 
            // Konva name selector is '.name'.
            // Let's ensure name is unique.
            if (selectedNode) {
                transformerRef.current.nodes([selectedNode]);
                transformerRef.current.getLayer().batchDraw();
            } else {
                transformerRef.current.nodes([]);
            }
        } else if (transformerRef.current) {
            transformerRef.current.nodes([]);
        }
    }, [selectedId, patches]);

    const handleWheel = (e) => {
        e.evt.preventDefault();
        const scaleBy = 1.05;
        const stage = stageRef.current;
        const oldScale = stage.scaleX();
        const pointer = stage.getPointerPosition();

        if (e.evt.ctrlKey || e.evt.metaKey) {
            // ZOOM
            const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
            const mousePointTo = {
                x: (pointer.x - stage.x()) / oldScale,
                y: (pointer.y - stage.y()) / oldScale,
            };

            const newPos = {
                x: pointer.x - mousePointTo.x * newScale,
                y: pointer.y - mousePointTo.y * newScale,
            };

            setStage({ scale: newScale, x: newPos.x, y: newPos.y });
        } else {
            // PAN
            setStage(prev => ({
                ...prev,
                x: prev.x - e.evt.deltaX,
                y: prev.y - e.evt.deltaY
            }));
        }
    };

    // Selection Tool Logic
    const handleMouseDown = (e) => {
        if (tool === 'area-select') {
            isSelecting.current = true;
            const pos = stageRef.current.getRelativePointerPosition();
            setSelectionRect({ x: pos.x, y: pos.y, width: 0, height: 0, startX: pos.x, startY: pos.y });
        } else if (tool === 'select') {
            // Deselect if clicked on empty stage
            const clickedOnEmpty = e.target === stageRef.current;
            if (clickedOnEmpty) setSelectedId(null);
        }
    };

    const handleMouseMove = (e) => {
        if (tool === 'area-select' && isSelecting.current) {
            const pos = stageRef.current.getRelativePointerPosition();
            const sx = selectionRect.startX;
            const sy = selectionRect.startY;
            setSelectionRect({
                startX: sx, startY: sy,
                x: Math.min(sx, pos.x),
                y: Math.min(sy, pos.y),
                width: Math.abs(pos.x - sx),
                height: Math.abs(pos.y - sy)
            });
        }
    };

    const handleMouseUp = () => {
        if (tool === 'area-select' && isSelecting.current) {
            isSelecting.current = false;
            if (selectionRect && selectionRect.width > 5 && selectionRect.height > 5) {
                captureSelection(selectionRect);
            }
            setSelectionRect(null);
            setTool('select'); // Auto revert to select
        }
    };

    const captureSelection = async (rect) => {
        // Need to identify which page is under this rect.
        // Similar to previous logic, we iterate pages and check overlap.
        let currentY = 0;
        const spacing = 40;

        // Sort Pages
        const sortedPageNums = Object.keys(pageCanvases).sort((a, b) => Number(a) - Number(b));

        for (const pNum of sortedPageNums) {
            const cvs = pageCanvases[pNum];
            if (!cvs) continue;

            const pageYStart = currentY;
            const pageYEnd = currentY + cvs.height;

            // Check if rect starts within this page vertically
            // Simplifying assumption: selection is within one page.
            if (rect.y >= pageYStart && rect.y <= pageYEnd) {
                // Found Page
                const relativeY = rect.y - pageYStart;

                // Capture from source canvas
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = rect.width;
                tempCanvas.height = rect.height;
                const ctx = tempCanvas.getContext('2d');

                // Draw clipped
                ctx.drawImage(cvs, rect.x, relativeY, rect.width, rect.height, 0, 0, rect.width, rect.height);

                setPendingSelection({
                    pageNum: Number(pNum),
                    rect: { ...rect, y: relativeY }, // Store page-relative Y
                    imageData: tempCanvas.toDataURL()
                });
                break;
            }
            currentY += cvs.height + spacing;
        }
    };

    const handleGenerate = async (prompt) => {
        if (!pendingSelection) return;
        setIsGenerating(true);
        try {
            // DEBUG MODE: Bypass API call
            // const call = httpsCallable(functions, 'generateImage');
            // const res = await call({ image: pendingSelection.imageData, prompt });
            // const dataUrl = `data:${res.data.mimeType};base64,${res.data.image}`;

            // USE LOCAL IMAGE DIRECTLY
            const dataUrl = pendingSelection.imageData;

            // Calculate absolute Y for the new patch (which is page-relative + pageY)
            // Wait, our Konva world is continuous vertical stack.
            // But our Patch model stores `y` relative to PAGE.
            // So we need to compute `y` correctly when displaying (pageOffset + patch.y)
            // AND here we store just `patch.y` (page-relative).
            // BUT `URLImage` is rendered inside `Layer`. We need to position it ABSOLUTELY in the world.

            // Refactoring Patch Model: Let's store ABSOLUTE world coordinates for simplicity in Konva?
            // User might re-order pages later? No, PDF is static.
            // Absolute coordinates are easiest for Konva.

            // Wait, previous code stored page-relative Y.
            // Let's stick to Absolute World Coordinates for the `patches` state to make Konva Drag/Drop easy.
            // If we need to export back to PDF coordinates later, we subtract page offset.

            // So: calculate Absolute Y where the selection was.
            // The `pendingSelection.rect` has `y` relative to page (from logic above).
            // Actually `captureSelection` receives `rect.y` in WORLD coords (because `getRelativePointerPosition` on Stage).
            // So `rect.y` IS absolute world y.

            const newPatch = {
                id: Date.now().toString(),
                page: pendingSelection.pageNum, // Keep track of origin page
                x: pendingSelection.rect.x,
                y: pendingSelection.rect.y, // Absolute Y
                width: pendingSelection.rect.width,
                height: pendingSelection.rect.height,
                rotation: 0,
                image: dataUrl,
                opacity: 1, brightness: 100, contrast: 100, blur: 0, blendMode: 'normal'
            };

            setPatches(prev => [...prev, newPatch]);
            setPendingSelection(null);
        } catch (e) {
            alert(e.message);
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="flex flex-col h-screen bg-[#0f0f0f] text-white overflow-hidden select-none">
            {/* TOOLBAR */}
            <div className="h-16 border-b border-white/10 flex items-center justify-between px-6 bg-[#1a1a1a] z-50">
                <div className="flex items-center gap-4">
                    <h1 className="font-bold tracking-tighter text-xl">CANVAS<span className="text-indigo-500">PRO</span></h1>
                    {file && <span className="text-xs text-neutral-500 font-mono">{file.name}</span>}
                </div>
                <div className="flex gap-2">
                    <div className="flex bg-neutral-800 rounded-lg p-1 gap-1">
                        <button onClick={() => setTool('select')} className={`p-2 rounded ${tool === 'select' ? 'bg-indigo-600' : 'hover:bg-white/5'}`}>
                            <MousePointer2 size={18} />
                        </button>
                        <button onClick={() => setTool('hand')} className={`p-2 rounded ${tool === 'hand' ? 'bg-indigo-600' : 'hover:bg-white/5'}`}>
                            <Hand size={18} />
                        </button>
                        <button onClick={() => setTool('area-select')} className={`p-2 rounded ${tool === 'area-select' ? 'bg-indigo-600' : 'hover:bg-white/5'}`}>
                            <Scan size={18} />
                        </button>
                    </div>

                    {!file && (
                        <label className="bg-indigo-600 px-4 py-2 rounded-lg text-sm cursor-pointer hover:bg-indigo-500 flex items-center gap-2">
                            <Upload size={16} /> Upload PDF
                            <input type="file" className="hidden" accept="application/pdf" onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} />
                        </label>
                    )}
                </div>
            </div>

            <div className="flex-1 relative bg-[#1a1a1a]">
                <Stage
                    width={stageSize.width}
                    height={stageSize.height}
                    scaleX={stage.scale}
                    scaleY={stage.scale}
                    x={stage.x}
                    y={stage.y}
                    draggable={tool === 'hand'}
                    onWheel={handleWheel}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    ref={stageRef}
                    className="bg-[#0f0f0f]"
                >
                    <Layer>
                        {/* PDF Pages Stack */}
                        <Group>
                            {Object.keys(pageCanvases)
                                .sort((a, b) => Number(a) - Number(b))
                                .map((pageNum, index) => {
                                    const cvs = pageCanvases[pageNum];
                                    // Calculate Y offset based on previous pages
                                    let yOffset = 0;
                                    for (let i = 1; i < Number(pageNum); i++) {
                                        if (pageCanvases[i]) yOffset += pageCanvases[i].height + 40; // 40px spacing
                                    }

                                    return (
                                        <KonvaImage
                                            key={pageNum}
                                            image={cvs}
                                            y={yOffset}
                                            shadowColor="black" shadowBlur={20} shadowOpacity={0.3}
                                        />
                                    )
                                })
                            }
                        </Group>

                        {/* Patches */}
                        {patches.map(patch => (
                            <URLImage
                                key={patch.id}
                                patch={patch}
                                isSelected={patch.id === selectedId}
                                onSelect={() => {
                                    if (tool === 'select') setSelectedId(patch.id);
                                }}
                                onChange={(newAttrs) => {
                                    setPatches(ps => ps.map(p => p.id === patch.id ? { ...p, ...newAttrs } : p));
                                }}
                            />
                        ))}

                        {/* Selection Rect */}
                        {selectionRect && (
                            <Rect
                                x={selectionRect.x}
                                y={selectionRect.y}
                                width={selectionRect.width}
                                height={selectionRect.height}
                                stroke="#6366f1"
                                strokeWidth={2}
                                fill="rgba(99, 102, 241, 0.2)"
                            />
                        )}

                        <Transformer ref={transformerRef} />
                    </Layer>
                </Stage>

                {/* Properties Panel Overlay */}
                {selectedId && patches.find(p => p.id === selectedId) && (
                    <div className="absolute right-4 top-4 w-64 bg-neutral-900/90 backdrop-blur border border-white/10 rounded-xl p-4 shadow-2xl">
                        <PropertiesPanel
                            patch={patches.find(p => p.id === selectedId)}
                            onUpdate={(upd) => setPatches(ps => ps.map(p => p.id === selectedId ? { ...p, ...upd } : p))}
                        />
                    </div>
                )}
            </div>

            {/* Hidden Offscreen PDF Rendering */}
            <div className="fixed top-0 left-[200vw] pointer-events-none opacity-0">
                <Document file={file} onLoadSuccess={({ numPages }) => setNumPages(numPages)}>
                    {Array.from(new Array(numPages), (_, i) => i + 1).map((pageNum) => (
                        <Page key={pageNum} pageNumber={pageNum} scale={2}
                            renderTextLayer={false} renderAnnotationLayer={false}
                            canvasRef={(canvas) => {
                                if (canvas) {
                                    setPageCanvases(prev => {
                                        if (prev[pageNum] === canvas) return prev;
                                        return { ...prev, [pageNum]: canvas };
                                    });
                                }
                            }}
                        />
                    ))}
                </Document>
            </div>

            {pendingSelection && (
                <PromptPopup onSubmit={handleGenerate} onCancel={() => setPendingSelection(null)} isGenerating={isGenerating} imageData={pendingSelection.imageData} />
            )}
        </div>
    );
}

// Side Components
function PromptPopup({ onSubmit, onCancel, isGenerating, imageData }) {
    const [prompt, setPrompt] = useState('');
    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-4" onClick={(e) => e.stopPropagation()}>
            <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
                <div className="aspect-video bg-black flex items-center justify-center p-4">
                    <img src={imageData} className="max-h-full rounded shadow-lg" alt="Capture" />
                </div>
                <div className="p-6">
                    <textarea value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="Describe what you want to generate..."
                        className="w-full bg-black rounded-xl p-4 border border-white/10 mb-4 focus:border-indigo-500 outline-none h-24 resize-none text-sm" autoFocus />
                    <div className="flex gap-4">
                        <button onClick={onCancel} className="flex-1 py-2.5 bg-white/5 rounded-xl hover:bg-white/10 text-sm font-medium">Cancel</button>
                        <button onClick={() => onSubmit(prompt)} disabled={!prompt || isGenerating}
                            className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl flex items-center justify-center gap-2 text-sm font-bold text-white transition-colors">
                            {isGenerating ? <Loader2 className="animate-spin" size={16} /> : "Generate Patch"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

function PropertiesPanel({ patch, onUpdate }) {
    const Row = ({ label, children }) => (
        <div className="mb-4 last:mb-0">
            <label className="text-[10px] text-neutral-500 uppercase font-bold tracking-widest block mb-2">{label}</label>
            {children}
        </div>
    );

    return (
        <div>
            <h2 className="text-xs font-bold border-b border-white/10 pb-2 mb-4 text-neutral-300">LAYER PROPERTIES</h2>
            <Row label="Opacity">
                <input type="range" min="0" max="1" step="0.01" value={patch.opacity ?? 1}
                    onChange={e => onUpdate({ opacity: Number(e.target.value) })} className="w-full accent-indigo-500 h-1 bg-white/10 rounded-full appearance-none" />
            </Row>
            <Row label="Blend Mode">
                <select value={patch.blendMode ?? 'normal'} onChange={e => onUpdate({ blendMode: e.target.value })}
                    className="w-full bg-neutral-800 rounded p-1.5 text-xs border border-white/10 text-neutral-300 outline-none focus:border-indigo-500">
                    {['normal', 'multiply', 'screen', 'overlay', 'darken', 'difference', 'lighten'].map(m => <option key={m} value={m}>{m}</option>)}
                </select>
            </Row>
            <Row label="Adjustments">
                <div className="space-y-3">
                    {['brightness', 'contrast', 'blur'].map(effect => (
                        <div key={effect} className="flex items-center gap-2">
                            <span className="text-[10px] w-12 text-neutral-400 capitalize">{effect}</span>
                            <input type="range"
                                min={effect === 'blur' ? 0 : 0}
                                max={effect === 'blur' ? 20 : 200}
                                value={patch[effect] ?? (effect === 'blur' ? 0 : 100)}
                                onChange={e => onUpdate({ [effect]: Number(e.target.value) })}
                                className="flex-1 h-1 accent-indigo-500 bg-white/10 rounded-full appearance-none"
                            />
                        </div>
                    ))}
                </div>
            </Row>
        </div>
    );
}