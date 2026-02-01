"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { Stage, Layer, Image as KonvaImage, Transformer, Rect } from 'react-konva';
import Konva from 'konva';
import useImage from 'use-image';
import { ZoomIn, ZoomOut, Scan, Upload, Loader2, Send, Hand, MousePointer2, Download, Maximize2, ChevronLeft, ChevronRight, Move, CreditCard, LogOut, User, History as HistoryIcon, X, Expand } from "lucide-react";
import { httpsCallable } from "firebase/functions";
import { functions, db } from "@/lib/firebase";
import { collection, query, where, orderBy, getDocs } from "firebase/firestore";
import { PDFDocument } from 'pdf-lib';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import CreditsDisplay, { dispatchCreditsUpdated } from './CreditsDisplay';
import AdminPanel from './AdminPanel';
import TransactionHistoryModal from './TransactionHistoryModal';
import PricingModal from './PricingModal';
import { usePayment } from '@/hooks/usePayment';
import { useAuth } from '@/hooks/useAuth';
import { isAdmin, ensureUserDocument } from '@/lib/payment';
import Toast from './Toast';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;


// Mobile Detection Hook
function useIsMobile() {
    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth < 768); // Tailwind 'md' breakpoint
        };

        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    return isMobile;
}

// Helper to get distance between two points
function getDistance(p1, p2) {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
}

// Helper to get center of two points
function getCenter(p1, p2) {
    return {
        x: (p1.x + p2.x) / 2,
        y: (p1.y + p2.y) / 2,
    };
}


// Compact Thumbnail Component for sidebar
function CompactThumbnail({ pageNum, canvas, isActive, onClick }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: pageNum,
        disabled: false // Enable sorting but handle clicks separately
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    const handleClick = (e) => {
        // Only trigger onClick if we're not in the middle of a drag
        if (!isDragging) {
            e.stopPropagation();
            onClick();
        }
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`relative rounded border transition-all group ${isActive ? 'border-white bg-white/10' : 'border-white/10 hover:border-white/20 hover:bg-white/5'
                }`}
        >
            {/* Drag handle area - left side with grip dots */}
            <div
                {...attributes}
                {...listeners}
                className="absolute left-1 top-1/2 -translate-y-1/2 w-3 h-8 bg-white/5 hover:bg-white/10 rounded cursor-grab active:cursor-grabbing z-10 flex items-center justify-center"
                title="Drag to reorder"
            >
                <div className="flex flex-col gap-0.5">
                    <div className="w-1 h-1 bg-neutral-400 rounded-full"></div>
                    <div className="w-1 h-1 bg-neutral-400 rounded-full"></div>
                    <div className="w-1 h-1 bg-neutral-400 rounded-full"></div>
                </div>
            </div>

            {/* Click area - main content */}
            <div
                onClick={handleClick}
                className="aspect-[3/4] p-2 cursor-pointer pl-6"
            >
                <canvas
                    ref={(el) => {
                        if (el && canvas) {
                            const ctx = el.getContext('2d');
                            const targetWidth = 150;
                            // Handle High DPI
                            const dpr = window.devicePixelRatio || 1;
                            const scale = targetWidth / canvas.width;

                            el.width = targetWidth * dpr;
                            el.height = canvas.height * scale * dpr;
                            el.style.width = `${targetWidth}px`;
                            el.style.height = `${canvas.height * scale}px`;

                            ctx.scale(dpr, dpr);
                            ctx.drawImage(canvas, 0, 0, targetWidth, canvas.height * scale);
                        }
                    }}
                    className="w-full h-full rounded shadow-sm pointer-events-none"
                />
            </div>
            <div className="absolute bottom-1 right-1 bg-black/70 text-white text-xs px-1.5 py-0.5 rounded pointer-events-none">
                {pageNum}
            </div>
        </div>
    );
}

// Sortable Thumbnail Component
function SortableThumbnail({ pageNum, canvas, isActive, onClick }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: pageNum });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            {...attributes}
            {...listeners}
            onClick={onClick}
            className={`relative cursor-pointer rounded border-2 transition-all ${isActive ? 'border-white shadow-lg' : 'border-white/20 hover:border-white/40'
                }`}
        >
            <canvas
                ref={(el) => {
                    if (el && canvas) {
                        const ctx = el.getContext('2d');
                        const dpr = window.devicePixelRatio || 1;
                        const scale = 100 / canvas.height; // Scale to 100px height

                        el.width = canvas.width * scale * dpr;
                        el.height = 100 * dpr;
                        el.style.width = `${canvas.width * scale}px`;
                        el.style.height = '100px';

                        ctx.scale(dpr, dpr);
                        ctx.drawImage(canvas, 0, 0, canvas.width * scale, 100);
                    }
                }}
                className="rounded"
            />
            <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-white text-xs text-center py-1">
                {pageNum}
            </div>
        </div>
    );
}

// Helper component for loading images in Konva
const URLImage = ({ patch, isSelected, onSelect, onChange }) => {
    const [image] = useImage(patch.image);
    const shapeRef = useRef();
    const [isChanging, setIsChanging] = useState(false);

    useEffect(() => {
        if (shapeRef.current && !isChanging) {
            // Only cache if filters are actually active to save memory/CPU
            const hasFilters = patch.brightness !== 100 || patch.contrast !== 100 || patch.blur > 0 || patch.noise > 0;

            if (hasFilters) {
                shapeRef.current.cache();
            } else {
                shapeRef.current.clearCache();
            }

            shapeRef.current.getLayer().batchDraw();
        }
    }, [patch.brightness, patch.contrast, patch.blur, patch.noise, patch.width, patch.height, isChanging]);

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
            filters={isChanging ? [] : [Konva.Filters.Brighten, Konva.Filters.Contrast, Konva.Filters.Blur, Konva.Filters.Noise]}
            brightness={(patch.brightness - 100) / 100} // Konva takes -1 to 1
            contrast={(patch.contrast - 100) / 100} // Konva takes -100 to 100 usually, but let's check docs. 
            // Konva Contrast: -100 to 100 generally. Standard is 0. 
            // Our slider is 0-200, default 100. So (val - 100).
            blurRadius={patch.blur ?? 0}
            noise={patch.noise ?? 0}
            imageSmoothingEnabled={false} // Disable smoothing for crisp rendering

            onDragStart={() => setIsChanging(true)}
            onDragEnd={(e) => {
                setIsChanging(false);
                onChange({
                    x: e.target.x(),
                    y: e.target.y(),
                });
            }}
            onTransformStart={() => setIsChanging(true)}
            onTransformEnd={(e) => {
                setIsChanging(false);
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
    const isMobile = useIsMobile();

    // Add slider styles to head
    useEffect(() => {
        if (typeof document !== 'undefined') {
            const style = document.createElement('style');
            style.textContent = `
                .slider-thumb::-webkit-slider-thumb {
                    appearance: none;
                    height: 16px;
                    width: 16px;
                    border-radius: 50%;
                    background: #ffffff;
                    cursor: pointer;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                    border: 2px solid #525252;
                    transition: background-color 0.2s ease;
                }
                .slider-thumb::-webkit-slider-thumb:hover {
                    background: #f5f5f5;
                    transform: scale(1.1);
                }
                .slider-thumb::-webkit-slider-thumb:active {
                    background: #e5e5e5;
                    transform: scale(1.05);
                }
                .slider-thumb::-moz-range-thumb {
                    appearance: none;
                    height: 16px;
                    width: 16px;
                    border-radius: 50%;
                    background: #ffffff;
                    cursor: pointer;
                    border: 2px solid #525252;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                }
                .slider-thumb::-moz-range-thumb:hover {
                    background: #f5f5f5;
                }
                .slider-thumb::-moz-range-thumb:active {
                    background: #e5e5e5;
                }
                .slider-track::-webkit-slider-track {
                    appearance: none;
                    height: 100%;
                    border-radius: inherit;
                }
                .slider-track::-moz-range-track {
                    height: 100%;
                    border-radius: inherit;
                    border: none;
                    background: transparent;
                }
                
                /* Dark scrollbars for canvas */
                .pdf-canvas-container::-webkit-scrollbar {
                    width: 8px;
                    height: 8px;
                }
                .pdf-canvas-container::-webkit-scrollbar-track {
                    background: rgba(0, 0, 0, 0.2);
                    border-radius: 4px;
                }
                .pdf-canvas-container::-webkit-scrollbar-thumb {
                    background-color: rgba(255, 255, 255, 0.15);
                    border-radius: 4px;
                    border: 1px solid rgba(255, 255, 255, 0.1);
                }
                .pdf-canvas-container::-webkit-scrollbar-thumb:hover {
                    background-color: rgba(255, 255, 255, 0.25);
                }
                .pdf-canvas-container::-webkit-scrollbar-corner {
                    background: rgba(0, 0, 0, 0.2);
                }
                
                /* Dark scrollbars for sidebar */
                .sidebar-scroll::-webkit-scrollbar {
                    width: 6px;
                }
                .sidebar-scroll::-webkit-scrollbar-track {
                    background: rgba(0, 0, 0, 0.1);
                    border-radius: 3px;
                }
                .sidebar-scroll::-webkit-scrollbar-thumb {
                    background-color: rgba(255, 255, 255, 0.1);
                    border-radius: 3px;
                }
                .sidebar-scroll::-webkit-scrollbar-thumb:hover {
                    background-color: rgba(255, 255, 255, 0.2);
                }
            `;
            document.head.appendChild(style);
            return () => document.head.removeChild(style);
        }
    }, []);

    const [file, setFile] = useState(null);
    const [numPages, setNumPages] = useState(0);
    const [pageCanvases, setPageCanvases] = useState({}); // Stores rendered PDF canvases { pageNum: canvas }
    const [pageOrder, setPageOrder] = useState([]); // Custom page ordering [1, 2, 3, ...]
    const [pixelRatio, setPixelRatio] = useState(1);
    const pdfScale = useMemo(() => Math.max(pixelRatio, 2) * 2, [pixelRatio]);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            setPixelRatio(window.devicePixelRatio || 1);
        }
    }, []);

    // Stage State
    const [stage, setStage] = useState({ scale: 1, x: 0, y: 0 });
    const [stageSize, setStageSize] = useState({ width: 0, height: 0 });

    const [patches, setPatches] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [tool, setTool] = useState('hand'); // 'select', 'hand', 'area-select', 'zoom'
    const [showThumbnails, setShowThumbnails] = useState(true);

    // Current page being displayed
    const [currentPage, setCurrentPage] = useState(1);

    // Selection Rect State
    const [selectionRect, setSelectionRect] = useState(null); // { x, y, width, height }
    const isSelecting = useRef(false);

    // Panning state
    const [isPanning, setIsPanning] = useState(false);
    const [isSpacePressed, setIsSpacePressed] = useState(false);
    const panStart = useRef({ x: 0, y: 0 });

    // Zoom drag state
    const [isZoomDragging, setIsZoomDragging] = useState(false);
    const zoomDragStart = useRef({ x: 0, y: 0, scale: 1 });
    const zoomDragPointer = useRef({ x: 0, y: 0 });

    // Touch Handling State (Pinch Zoom)
    const lastCenter = useRef(null);
    const lastDist = useRef(0);

    const handleTouchStart = (e) => {
        if (e.evt.touches.length === 2) {
            e.evt.preventDefault(); // Prevent browser zoom
            const touch1 = e.evt.touches[0];
            const touch2 = e.evt.touches[1];

            lastDist.current = getDistance(
                { x: touch1.clientX, y: touch1.clientY },
                { x: touch2.clientX, y: touch2.clientY }
            );

            lastCenter.current = getCenter(
                { x: touch1.clientX, y: touch1.clientY },
                { x: touch2.clientX, y: touch2.clientY }
            );
        }
    };

    const handleTouchMove = (e) => {
        const stage = stageRef.current;
        if (!stage) return;

        if (e.evt.touches.length === 2) {
            e.evt.preventDefault();

            const touch1 = e.evt.touches[0];
            const touch2 = e.evt.touches[1];

            const newDist = getDistance(
                { x: touch1.clientX, y: touch1.clientY },
                { x: touch2.clientX, y: touch2.clientY }
            );

            const newCenter = getCenter(
                { x: touch1.clientX, y: touch1.clientY },
                { x: touch2.clientX, y: touch2.clientY }
            );

            if (!lastCenter.current || lastDist.current === 0) {
                return;
            }

            const pointTo = {
                x: (lastCenter.current.x - stage.x()) / stage.scaleX(),
                y: (lastCenter.current.y - stage.y()) / stage.scaleX(),
            };

            const scale = stage.scaleX() * (newDist / lastDist.current);

            const dx = newCenter.x - lastCenter.current.x;
            const dy = newCenter.y - lastCenter.current.y;

            const newPos = {
                x: newCenter.x - pointTo.x * scale,
                y: newCenter.y - pointTo.y * scale,
            };

            stage.scale({ x: scale, y: scale });
            stage.position(newPos);
            stage.batchDraw();

            lastDist.current = newDist;
            lastCenter.current = newCenter;
        }
    };

    const handleTouchEnd = (e) => {
        if (e.evt.touches.length < 2) {
            lastDist.current = 0;
            lastCenter.current = null;

            // Sync React state
            const stage = stageRef.current;
            if (stage) {
                setStage({
                    scale: stage.scaleX(),
                    x: stage.x(),
                    y: stage.y()
                });
            }
        }
    };

    // AI Generation
    const [pendingSelection, setPendingSelection] = useState(null);
    const [isGenerating, setIsGenerating] = useState(false);

    // Toast Notification
    const [toast, setToast] = useState(null);
    const showToast = (message, type = 'info') => {
        setToast({ message, type });
    };

    // Payment and Credits
    const [showAdminPanel, setShowAdminPanel] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [showPricing, setShowPricing] = useState(false);
    const { user, logout } = useAuth();
    const { credits, loadCredits, useCredits, hasCredits } = usePayment();

    // Check if current user is admin
    const userIsAdmin = user && isAdmin(user.email);

    // Ensure user document exists when user logs in
    useEffect(() => {
        if (user && user.uid && user.email) {
            ensureUserDocument(user.uid, user.email).catch(console.error);
        }
    }, [user]);

    const stageRef = useRef(null);
    const transformerRef = useRef(null);

    // DnD sensors for thumbnail reordering
    const sensors = useSensors(useSensor(PointerSensor));

    // Initialize page order when PDF loads
    useEffect(() => {
        if (numPages > 0) {
            setPageOrder(Array.from({ length: numPages }, (_, i) => i + 1));
        }
    }, [numPages]);

    // Close thumbnails on mobile by default
    useEffect(() => {
        if (isMobile) {
            setShowThumbnails(false);
        }
    }, [isMobile]);

    // Load user credits on component mount
    useEffect(() => {
        if (user?.uid) {
            loadCredits();
        }
    }, [user, loadCredits]);

    // Resize handling
    useEffect(() => {
        const checkSize = () => {
            const sidebarWidth = (numPages > 0 && !isMobile) ? (showThumbnails ? 200 : 40) : 0;
            setStageSize({
                width: window.innerWidth - sidebarWidth,
                height: window.innerHeight - 56 // New Header height (56px)
            });
        };
        checkSize();
        window.addEventListener('resize', checkSize);
        return () => window.removeEventListener('resize', checkSize);
    }, [showThumbnails, numPages, isMobile]);

    // Add keyboard listeners for space key panning
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.code === 'Space' && !e.repeat) {
                // Only prevent default if not typing in an input field
                const isInputField = e.target.tagName === 'INPUT' ||
                    e.target.tagName === 'TEXTAREA' ||
                    e.target.contentEditable === 'true' ||
                    e.target.isContentEditable ||
                    e.target.closest('textarea') ||
                    e.target.closest('input');
                if (!isInputField) {
                    e.preventDefault();
                    setIsSpacePressed(true);
                }
            }
        };

        const handleKeyUp = (e) => {
            if (e.code === 'Space') {
                // Only handle space key up if it's not in an input field
                const isInputField = e.target.tagName === 'INPUT' ||
                    e.target.tagName === 'TEXTAREA' ||
                    e.target.contentEditable === 'true' ||
                    e.target.isContentEditable ||
                    e.target.closest('textarea') ||
                    e.target.closest('input');
                if (!isInputField) {
                    e.preventDefault();
                    setIsSpacePressed(false);
                    setIsPanning(false);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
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
        const stage = stageRef.current;
        if (!stage) return;

        if (e.evt.ctrlKey || e.evt.metaKey || tool === 'zoom') {
            // ZOOM - velocity-based for natural feeling like Figma
            e.evt.preventDefault();

            const oldScale = stage.scaleX();
            const pointer = stage.getPointerPosition();

            // Use deltaY to determine zoom speed - faster scroll = faster zoom
            const delta = e.evt.deltaY;
            const speed = Math.abs(delta);

            // Dynamic scale factor based on scroll speed
            // Slow scroll: smaller steps, Fast scroll: bigger steps
            const baseScale = 1.002;
            const speedMultiplier = Math.min(speed / 3, 50); // Cap at 50 for safety
            const scaleBy = Math.pow(baseScale, speedMultiplier);

            let newScale = delta < 0 ? oldScale * scaleBy : oldScale / scaleBy;

            // Smooth limits with easing near boundaries
            newScale = Math.max(0.05, Math.min(10, newScale)); // Wider range: 5% to 1000%

            const mousePointTo = {
                x: (pointer.x - stage.x()) / oldScale,
                y: (pointer.y - stage.y()) / oldScale,
            };

            const newPos = {
                x: pointer.x - mousePointTo.x * newScale,
                y: pointer.y - mousePointTo.y * newScale,
            };

            // Use direct stage manipulation for smoother performance
            stage.scale({ x: newScale, y: newScale });
            stage.position(newPos);
            stage.batchDraw();

            // Update React state with slight delay to avoid blocking
            requestAnimationFrame(() => {
                setStage({ scale: newScale, x: newPos.x, y: newPos.y });
            });
        } else if (e.evt.shiftKey || tool === 'hand' || isSpacePressed) {
            // PAN - with shift key, hand tool, or space key pressed
            e.evt.preventDefault();

            const panSpeed = 1.5;
            const newX = stage.x() - e.evt.deltaX;
            const newY = stage.y() - e.evt.deltaY;

            stage.position({ x: newX, y: newY });
            stage.batchDraw();

            requestAnimationFrame(() => {
                setStage(prev => ({
                    ...prev,
                    x: newX,
                    y: newY
                }));
            });
        } else {
            // Default to panning when no modifier keys
            e.evt.preventDefault();

            const panSpeed = 1.5;
            const newX = stage.x() - e.evt.deltaX;
            const newY = stage.y() - e.evt.deltaY;

            stage.position({ x: newX, y: newY });
            stage.batchDraw();

            requestAnimationFrame(() => {
                setStage(prev => ({
                    ...prev,
                    x: newX,
                    y: newY
                }));
            });
        }
    };

    // Selection Tool Logic
    const handleMouseDown = (e) => {
        const stage = stageRef.current;
        if (!stage) return;

        const pos = stage.getPointerPosition();

        if (e.evt.button === 1 || isSpacePressed || tool === 'hand') {
            // Middle mouse button, space key, or hand tool - start panning
            e.evt.preventDefault();
            setIsPanning(true);
            panStart.current = { x: pos.x - stage.x(), y: pos.y - stage.y() };
        } else if (tool === 'zoom') {
            // Zoom mode - click and drag to zoom
            e.evt.preventDefault();
            setIsZoomDragging(true);

            // Store initial state for zoom calculation
            zoomDragStart.current = {
                x: pos.x,
                y: pos.y,
                scale: stage.scaleX()
            };

            // Store the exact click point for zoom centering
            zoomDragPointer.current = { x: pos.x, y: pos.y };
        } else if (tool === 'area-select') {
            isSelecting.current = true;
            const relPos = stage.getRelativePointerPosition();
            setSelectionRect({ x: relPos.x, y: relPos.y, width: 0, height: 0, startX: relPos.x, startY: relPos.y });
        } else if (tool === 'select') {
            // Deselect if clicked on empty stage
            const clickedOnEmpty = e.target === stage;
            if (clickedOnEmpty) setSelectedId(null);
        }
    };

    const handleMouseMove = (e) => {
        const stage = stageRef.current;
        if (!stage) return;

        const pos = stage.getPointerPosition();

        if (isPanning) {
            // Pan the canvas
            stage.position({
                x: pos.x - panStart.current.x,
                y: pos.y - panStart.current.y
            });
            stage.batchDraw();

            // Update state
            requestAnimationFrame(() => {
                setStage(prev => ({
                    ...prev,
                    x: pos.x - panStart.current.x,
                    y: pos.y - panStart.current.y
                }));
            });
        } else if (isZoomDragging && tool === 'zoom') {
            // Zoom drag - vertical movement controls zoom level
            const deltaY = zoomDragStart.current.y - pos.y;
            const sensitivity = 0.005; // Increased sensitivity

            // Calculate zoom factor based on drag distance
            const zoomMultiplier = Math.pow(1.01, deltaY);
            let newScale = zoomDragStart.current.scale * zoomMultiplier;
            newScale = Math.max(0.1, Math.min(newScale, 10));

            // Get the initial click point for zoom center
            const zoomCenter = zoomDragPointer.current;

            // Calculate the mouse point relative to the stage at the original scale
            const mousePointTo = {
                x: (zoomCenter.x - stage.x()) / stage.scaleX(),
                y: (zoomCenter.y - stage.y()) / stage.scaleY(),
            };

            // Calculate new position to keep the zoom center fixed
            const newPos = {
                x: zoomCenter.x - mousePointTo.x * newScale,
                y: zoomCenter.y - mousePointTo.y * newScale,
            };

            // Apply the transformation
            stage.scale({ x: newScale, y: newScale });
            stage.position(newPos);
            stage.batchDraw();

            // Update React state
            setStage({ scale: newScale, x: newPos.x, y: newPos.y });
        } else if (tool === 'area-select' && isSelecting.current) {
            const relPos = stage.getRelativePointerPosition();
            const sx = selectionRect.startX;
            const sy = selectionRect.startY;
            setSelectionRect({
                startX: sx, startY: sy,
                x: Math.min(sx, relPos.x),
                y: Math.min(sy, relPos.y),
                width: Math.abs(relPos.x - sx),
                height: Math.abs(relPos.y - sy)
            });
        }
    };

    const handleMouseUp = (e) => {
        if (isPanning) {
            setIsPanning(false);
        } else if (isZoomDragging) {
            setIsZoomDragging(false);
        } else if (tool === 'area-select' && isSelecting.current) {
            isSelecting.current = false;
            if (selectionRect && selectionRect.width > 5 && selectionRect.height > 5) {
                captureSelection(selectionRect);
            }
            setSelectionRect(null);
            setTool('select'); // Auto revert to select
        }
    };

    const captureSelection = async (rect) => {
        // In single-page view, selection is always on the current page
        const cvs = pageCanvases[currentPage];
        if (!cvs) return;

        // Capture from source canvas at full quality
        // Scale coordinates up to match source canvas resolution
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = rect.width * pdfScale;
        tempCanvas.height = rect.height * pdfScale;
        const ctx = tempCanvas.getContext('2d', {
            alpha: true,
            willReadFrequently: false
        });

        // Disable image smoothing for crisp capture
        ctx.imageSmoothingEnabled = false;

        // Draw clipped region from source canvas
        // Source coords (rect.x) are logical, need to scale to canvas coords
        ctx.drawImage(
            cvs,
            rect.x * pdfScale,
            rect.y * pdfScale,
            rect.width * pdfScale,
            rect.height * pdfScale,
            0,
            0,
            tempCanvas.width,
            tempCanvas.height
        );

        // Use PNG for lossless quality
        setPendingSelection({
            pageNum: currentPage,
            rect: rect, // Already page-relative (logical)
            imageData: tempCanvas.toDataURL('image/png', 1.0) // PNG at max quality
        });
    };

    const handleGenerate = async (prompt) => {
        if (!pendingSelection) return;

        // Check if user is authenticated
        if (!user) {
            showToast('Please login to use AI generation features.', 'error');
            return;
        }

        // Check if user has sufficient credits
        if (!hasCredits(1)) {
            if (userIsAdmin) {
                showToast('Even admins need credits! Please add some credits using the admin panel.', 'info');
                setShowAdminPanel(true);
            } else {
                showToast('Insufficient credits. Please contact whoabhaysharma@gmail.com to purchase more.', 'error');
            }
            return;
        }

        setIsGenerating(true);
        try {
            // Call Firebase function to generate image
            // Note: Credit deduction happens atomically in the cloud function
            const call = httpsCallable(functions, 'generateImage');
            const res = await call({ image: pendingSelection.imageData, prompt });
            const dataUrl = `data:${res.data.mimeType};base64,${res.data.image}`;

            // Create new patch with generated image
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

            // Dispatch credits updated event
            dispatchCreditsUpdated();
        } catch (e) {
            console.error("Generation failed:", e);

            // Handle errors with clear messages
            let errorMessage = e.message;

            // Prioritize the detailed message from the backend if available
            if (e.details?.message) {
                errorMessage = e.details.message;
            }

            // Map common Firebase error codes to user-friendly messages
            if (e.code === 'resource-exhausted') {
                if (!errorMessage.includes('Insufficient credits')) {
                    errorMessage = "Server busy (Quota Exceeded). Please try again later.";
                }
            } else if (e.code === 'internal') {
                // If it's an internal error but has a specific message, show it
                if (!errorMessage || errorMessage === 'internal') {
                    errorMessage = "Something went wrong on the server. Please try again.";
                }
            } else if (e.code === 'unavailable') {
                errorMessage = "Network error. Please check your connection.";
            }

            // Specific handling for credit errors
            if (errorMessage.toLowerCase().includes('insufficient credits')) {
                const actionMsg = userIsAdmin
                    ? 'Insufficient credits. Use the Admin Panel to add more.'
                    : 'Insufficient credits. Please contact whoabhaysharma@gmail.com to add more.';

                showToast(actionMsg, 'error');
                if (userIsAdmin) setShowAdminPanel(true);
            } else {
                // Show the actual error message for everything else
                showToast(errorMessage, 'error');
            }
        } finally {
            setIsGenerating(false);
        }
    };

    const exportPDF = async () => {
        if (!file) return;

        try {
            // Load the original PDF
            const arrayBuffer = await file.arrayBuffer();
            let sourcePdfDoc = await PDFDocument.load(arrayBuffer);

            // Create new PDF for export
            const pdfDoc = await PDFDocument.create();

            // Copy pages in current order
            for (const pageNum of pageOrder) {
                const [copiedPage] = await pdfDoc.copyPages(sourcePdfDoc, [pageNum - 1]);
                pdfDoc.addPage(copiedPage);
            }

            // Now draw patches on the new PDF pages
            const pages = pdfDoc.getPages();

            for (let i = 0; i < pageOrder.length; i++) {
                const originalPageNum = pageOrder[i];
                const page = pages[i]; // Use index in new PDF
                const pageCanvas = pageCanvases[originalPageNum];

                if (!pageCanvas) continue;

                // Get PDF page dimensions and canvas dimensions for scaling
                const { width: pdfWidth, height: pdfHeight } = page.getSize();
                const canvasWidth = pageCanvas.width;
                const canvasHeight = pageCanvas.height;

                // Calculate scaling factors
                // We need to account for pdfScale because the canvas is rendered at high resolution
                // but displayed scaled down. patch coordinates are in "display" units.
                const scaleX = (pdfWidth / canvasWidth) * pdfScale;
                const scaleY = (pdfHeight / canvasHeight) * pdfScale;

                // Find patches for the original page number
                const pagePatches = patches.filter(p => p.page === originalPageNum);

                for (const patch of pagePatches) {
                    try {
                        // Convert data URL to image bytes
                        const imageBytes = await fetch(patch.image).then(res => res.arrayBuffer());

                        // Embed image in PDF
                        let embeddedImage;
                        if (patch.image.startsWith('data:image/png')) {
                            embeddedImage = await pdfDoc.embedPng(imageBytes);
                        } else {
                            embeddedImage = await pdfDoc.embedJpg(imageBytes);
                        }

                        // Convert Konva coordinates to PDF coordinates
                        // Konva uses top-left origin, PDF uses bottom-left origin
                        // Scale from canvas resolution to PDF resolution
                        const pdfX = patch.x * scaleX;
                        const pdfY = pdfHeight - (patch.y * scaleY) - (patch.height * scaleY);
                        const patchWidth = patch.width * scaleX;
                        const patchHeight = patch.height * scaleY;

                        // Apply rotation if present
                        let rotationOptions = undefined;
                        if (patch.rotation && Math.abs(patch.rotation) > 0.1) {
                            rotationOptions = {
                                type: 'degrees',
                                angle: -patch.rotation // Negative to match Konva rotation direction
                            };
                        }

                        // Draw image on page with proper coordinate conversion
                        page.drawImage(embeddedImage, {
                            x: pdfX,
                            y: pdfY,
                            width: patchWidth,
                            height: patchHeight,
                            rotate: rotationOptions,
                            opacity: patch.opacity ?? 1,
                        });
                    } catch (patchError) {
                        console.warn('Failed to export patch:', patch.id, patchError);
                        // Continue with other patches even if one fails
                    }
                }
            }

            // Save and download
            const pdfBytes = await pdfDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = file.name.replace('.pdf', '_edited.pdf');
            a.click();
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Export error:', error);
            showToast('Failed to export PDF: ' + error.message, 'error');
        }
    };

    // Center view function
    const centerView = useCallback(() => {
        if (!pageCanvases[currentPage] || !stageRef.current) return;

        const canvas = pageCanvases[currentPage];
        const containerWidth = stageSize.width;
        const containerHeight = stageSize.height;

        // Calculate logical dimensions (Visual size)
        const logicalWidth = canvas.width / pdfScale;
        const logicalHeight = canvas.height / pdfScale;

        // Calculate scale to fit the page in viewport with some padding
        const scaleX = (containerWidth * 0.9) / logicalWidth;
        const scaleY = (containerHeight * 0.9) / logicalHeight;
        const fitScale = Math.min(scaleX, scaleY, 1); // Don't scale up beyond 100%

        // Center position
        const x = (containerWidth - logicalWidth * fitScale) / 2;
        const y = (containerHeight - logicalHeight * fitScale) / 2;

        // Smooth transition
        const stage = stageRef.current;
        const startScale = stage.scaleX();
        const startPos = stage.position();
        const duration = 300; // ms
        const startTime = Date.now();

        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);

            // Easing function (ease-out)
            const eased = 1 - Math.pow(1 - progress, 3);

            const currentScale = startScale + (fitScale - startScale) * eased;
            const currentX = startPos.x + (x - startPos.x) * eased;
            const currentY = startPos.y + (y - startPos.y) * eased;

            stage.scale({ x: currentScale, y: currentScale });
            stage.position({ x: currentX, y: currentY });
            stage.batchDraw();

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                setStage({ scale: fitScale, x, y });
            }
        };

        animate();
    }, [currentPage, pageCanvases, stageSize]);

    // Auto-center when page changes
    useEffect(() => {
        if (pageCanvases[currentPage] && stageRef.current) {
            // Small delay to ensure page is rendered
            const timer = setTimeout(() => {
                centerView();
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [currentPage, pageCanvases, centerView]);

    // Memoize the Heavy PDF Layer
    const backgroundPDF = useMemo(() => {
        if (!pageCanvases[currentPage]) return null;
        return (
            <KonvaImage
                image={pageCanvases[currentPage]}
                x={0}
                y={0}
                scaleX={1 / pdfScale}
                scaleY={1 / pdfScale}
                listening={false} // Optimization: Don't catch mouse events on the background
                perfectDrawEnabled={false} // Performance boost
                shadowColor="black"
                shadowBlur={20}
                shadowOpacity={0.3}
            />
        );
    }, [pageCanvases, currentPage, stageSize, pdfScale]);

    // Toggle zoom mode
    const toggleZoomMode = useCallback(() => {
        setTool(prevTool => prevTool === 'zoom' ? 'hand' : 'zoom');
    }, []);

    return (
        <div className="flex flex-col h-screen bg-[#0f0f0f] text-white overflow-hidden select-none">
            {/* TOOLBAR */}
            {/* TOP HEADER */}
            <div className={`h-14 border-b border-white/5 flex items-center justify-between ${isMobile ? 'px-4' : 'px-6'} bg-[#1a1a1a]/95 backdrop-blur-md z-50 transition-all duration-300`}>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center h-8 w-8 rounded-lg bg-white/5 border border-white/10 shadow-inner">
                            <Expand className="h-5 w-5 text-white" />
                        </div>
                        {!isMobile && <span className="font-bold text-lg tracking-tight text-white">Canvas Pro</span>}
                    </div>
                    {file && (
                        <div className="flex items-center gap-2 px-3 py-1 bg-white/5 rounded-full border border-white/5">
                            <span className={`text-xs text-neutral-400 font-mono truncate ${isMobile ? 'max-w-[100px]' : 'max-w-[200px]'}`}>{file.name}</span>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-4">
                    {file && !isMobile && (
                        <div className="flex items-center gap-2 mr-2">
                            <div className="flex items-center bg-black/20 rounded-lg p-1 border border-white/5">
                                <span className="text-xs text-neutral-400 font-mono px-3 py-1 min-w-[50px] text-center">
                                    {Math.round(stage.scale * 100)}%
                                </span>
                                <button
                                    onClick={centerView}
                                    className="p-1.5 hover:bg-white/10 rounded-md transition-colors text-neutral-400 hover:text-white"
                                    title="Fit to Screen"
                                >
                                    <Maximize2 size={14} />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* User Info & Credits Display */}
                    {user && (
                        <div className="flex items-center gap-3">
                            {/* Credits Display */}
                            {!isMobile && (
                                <CreditsDisplay
                                    onBuyCredits={() => {
                                        if (userIsAdmin) {
                                            setShowAdminPanel(true);
                                        } else {
                                            setShowPricing(true);
                                        }
                                    }}
                                    showAdminButton={true}
                                />
                            )}

                            {/* User Profile Pill */}
                            <div className="flex items-center gap-2 pl-1 pr-1 py-1 bg-white/5 rounded-full border border-white/5 hover:border-white/10 transition-colors">
                                <div className="w-8 h-8 rounded-full bg-neutral-800 flex items-center justify-center text-xs font-bold text-white shadow-inner">
                                    {user.email[0].toUpperCase()}
                                </div>

                                {userIsAdmin && !isMobile && (
                                    <span className="text-[10px] font-bold bg-white/10 text-neutral-300 px-2 py-0.5 rounded-full border border-indigo-500/20 mr-1">
                                        ADMIN
                                    </span>
                                )}

                                {/* History Button (User) */}
                                {user && !userIsAdmin && (
                                    <button
                                        onClick={() => setShowHistory(true)}
                                        className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-neutral-400 hover:text-white mr-1"
                                        title="View Transaction History"
                                    >
                                        <HistoryIcon size={16} />
                                    </button>
                                )}

                                {/* Logout Button */}
                                <button
                                    onClick={logout}
                                    className="p-1.5 hover:bg-red-500/20 rounded-full transition-colors text-neutral-400 hover:text-red-400 mr-0.5"
                                    title="Logout"
                                >
                                    <LogOut size={16} />
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="h-6 w-px bg-white/10 mx-1"></div>

                    {file && patches.length > 0 && (
                        <button
                            onClick={exportPDF}
                            className="bg-white hover:bg-neutral-200 text-black px-4 py-2 rounded-lg text-sm font-medium transition-all shadow-lg shadow-white/10 flex items-center gap-2"
                        >
                            <Download size={16} /> {!isMobile && "Export"}
                        </button>
                    )}

                    {!file && (
                        <label className="bg-white text-black px-4 py-2 rounded-lg text-sm font-bold cursor-pointer hover:bg-neutral-200 transition-colors flex items-center gap-2 shadow-lg shadow-white/10">
                            <Upload size={16} /> {!isMobile && "Upload PDF"}
                            <input type="file" className="hidden" accept="application/pdf" onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} />
                        </label>
                    )}
                </div>
            </div>


            <div className="flex flex-1 relative bg-[#1a1a1a] overflow-hidden">
                {/* Thumbnails Sidebar */}
                {numPages > 0 && (
                    <>
                        {/* Mobile Overlay */}
                        {isMobile && showThumbnails && (
                            <div
                                className="fixed inset-0 bg-black/50 z-40 backdrop-blur-sm"
                                onClick={() => setShowThumbnails(false)}
                            />
                        )}
                        <div className={`
                            ${isMobile
                                ? `fixed inset-y-0 left-0 z-50 w-[240px] shadow-2xl transform ${showThumbnails ? 'translate-x-0' : '-translate-x-full'}`
                                : `${showThumbnails ? 'w-[200px]' : 'w-[40px]'} border-r border-white/10`
                            }
                            bg-[#111111] transition-all duration-300 ease-in-out overflow-hidden flex flex-col h-full
                        `}>
                            {(showThumbnails || isMobile) ? (
                                <>
                                    <div className="p-3 border-b border-white/10 flex items-center justify-between flex-shrink-0">
                                        <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wide">Pages ({numPages})</h3>
                                        <button
                                            onClick={() => setShowThumbnails(false)}
                                            className="p-1.5 hover:bg-white/10 rounded transition-colors text-neutral-400 hover:text-white"
                                            title="Collapse sidebar"
                                        >
                                            <ChevronLeft size={14} />
                                        </button>
                                    </div>
                                <div className="flex-1 overflow-y-auto p-2 min-h-0 sidebar-scroll">
                                    <DndContext
                                        sensors={sensors}
                                        collisionDetection={closestCenter}
                                        onDragEnd={(event) => {
                                            const { active, over } = event;
                                            if (over && active.id !== over.id) {
                                                const oldIndex = pageOrder.indexOf(active.id);
                                                const newIndex = pageOrder.indexOf(over.id);
                                                const newOrder = [...pageOrder];
                                                newOrder.splice(oldIndex, 1);
                                                newOrder.splice(newIndex, 0, active.id);
                                                setPageOrder(newOrder);
                                            }
                                        }}
                                    >
                                        <SortableContext items={pageOrder} strategy={verticalListSortingStrategy}>
                                            <div className="space-y-2">
                                                {pageOrder.map((pageNum) => (
                                                    <CompactThumbnail
                                                        key={pageNum}
                                                        pageNum={pageNum}
                                                        canvas={pageCanvases[pageNum]}
                                                        isActive={pageNum === currentPage}
                                                        onClick={() => setCurrentPage(pageNum)}
                                                    />
                                                ))}
                                            </div>
                                        </SortableContext>
                                    </DndContext>
                                </div>
                                </>
                            ) : (
                                /* Collapsed State (Desktop only) */
                                <>
                                    {/* Edge hover area for expand */}
                                    <div
                                        className="absolute right-0 top-0 bottom-0 w-2 bg-transparent hover:bg-white/10 cursor-pointer transition-colors z-10"
                                        onClick={() => setShowThumbnails(true)}
                                        title="Click to expand sidebar"
                                    />

                                    <div className="p-2 border-b border-white/10 flex items-center justify-center flex-shrink-0">
                                        <button
                                            onClick={() => setShowThumbnails(true)}
                                            className="p-2 hover:bg-white/10 rounded transition-colors text-neutral-300 hover:text-white bg-white/5 border border-white/10"
                                            title="Expand sidebar"
                                        >
                                            <ChevronRight size={16} />
                                        </button>
                                    </div>
                                    <div className="flex-1 overflow-y-auto py-2 px-1 min-h-0 sidebar-scroll">
                                        <div className="flex flex-col items-center space-y-1">
                                            {pageOrder.map((pageNum) => (
                                                <button
                                                    key={pageNum}
                                                    onClick={() => setCurrentPage(pageNum)}
                                                    className={`w-6 h-6 text-xs rounded transition-colors flex-shrink-0 ${pageNum === currentPage
                                                        ? 'bg-indigo-600 text-white'
                                                        : 'bg-white/10 text-neutral-400 hover:bg-white/20 hover:text-white'
                                                        }`}
                                                    title={`Page ${pageNum}`}
                                                >
                                                    {pageNum}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </>
                )}

                {/* Main Canvas Area */}
                <div className="flex-1 relative overflow-auto pdf-canvas-container">
                    <div className="min-h-full min-w-full">
                        <Stage
                            width={stageSize.width}
                            height={stageSize.height}
                            scaleX={stage.scale}
                            scaleY={stage.scale}
                            x={stage.x}
                            y={stage.y}
                            draggable={tool === 'hand' && !isPanning && !isZoomDragging}
                            onWheel={handleWheel}
                            onTouchStart={handleTouchStart}
                            onTouchMove={handleTouchMove}
                            onTouchEnd={handleTouchEnd}
                            onMouseDown={handleMouseDown}
                            onMouseMove={handleMouseMove}
                            onMouseUp={handleMouseUp}
                            onDragMove={(e) => {
                                if (tool === 'hand') {
                                    setStage({
                                        scale: stage.scale,
                                        x: e.target.x(),
                                        y: e.target.y(),
                                    });
                                }
                            }}
                            onDragEnd={(e) => {
                                if (tool === 'hand') {
                                    setStage({
                                        scale: stage.scale,
                                        x: e.target.x(),
                                        y: e.target.y(),
                                    });
                                }
                            }}
                            ref={stageRef}
                            className="bg-[#0f0f0f]"
                            style={{
                                cursor: isPanning ? 'grabbing' :
                                    isZoomDragging ? 'ns-resize' :
                                        (isSpacePressed || tool === 'hand') ? 'grab' :
                                            tool === 'area-select' ? 'crosshair' :
                                                tool === 'zoom' ? 'zoom-in' : 'default'
                            }}
                            onContextMenu={(e) => {
                                if (tool === 'zoom') {
                                    e.evt.preventDefault(); // Prevent context menu in zoom mode
                                }
                            }}
                        >
                            <Layer>
                                {/* PDF Page - Single Page View */}
                                {backgroundPDF}

                                {/* Patches - Only for current page */}
                                {patches
                                    .filter(p => p.page === currentPage)
                                    .map((patch) => (
                                        <URLImage
                                            key={patch.id}
                                            patch={patch}
                                            isSelected={patch.id === selectedId}
                                            onSelect={() => setSelectedId(patch.id)}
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
                    </div>

                    {/* FLOATING TOOLBAR */}
                    <div className={`fixed z-40 transition-all duration-300 ${
                        isMobile
                        ? 'bottom-0 left-0 right-0 bg-neutral-900 border-t border-white/10 p-3 flex justify-around items-center pb-safe'
                        : 'bottom-8 left-1/2 -translate-x-1/2 bg-neutral-900/90 backdrop-blur-xl border border-white/10 rounded-full shadow-2xl p-1.5 flex items-center gap-1'
                    }`}>
                        <button
                            onClick={() => setTool('select')}
                            className={`p-2.5 rounded-full transition-all duration-200 group relative ${tool === 'select' ? 'bg-white text-black shadow-lg shadow-white/25' : 'hover:bg-white/10 text-neutral-400 hover:text-white'}`}
                        >
                            <MousePointer2 size={20} />
                            {!isMobile && <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">Select</span>}
                        </button>

                        {!isMobile && <div className="w-px h-6 bg-white/10 mx-1"></div>}

                        <button
                            onClick={() => setTool('hand')}
                            className={`p-2.5 rounded-full transition-all duration-200 group relative ${tool === 'hand' ? 'bg-white text-black shadow-lg shadow-white/25' : 'hover:bg-white/10 text-neutral-400 hover:text-white'}`}
                        >
                            <Hand size={20} />
                            {!isMobile && <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">Pan (Space)</span>}
                        </button>

                        <button
                            onClick={() => setTool('area-select')}
                            className={`p-2.5 rounded-full transition-all duration-200 group relative ${tool === 'area-select' ? 'bg-white text-black shadow-lg shadow-white/25' : 'hover:bg-white/10 text-neutral-400 hover:text-white'}`}
                        >
                            <Scan size={20} />
                            {!isMobile && <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">Area Select</span>}
                        </button>

                        {!isMobile && <div className="w-px h-6 bg-white/10 mx-1"></div>}

                        <button
                            onClick={toggleZoomMode}
                            className={`p-2.5 rounded-full transition-all duration-200 group relative ${tool === 'zoom' ? 'bg-yellow-500 text-black shadow-lg shadow-yellow-500/25' : 'hover:bg-white/10 text-neutral-400 hover:text-white'}`}
                        >
                            <ZoomIn size={20} />
                            {!isMobile && <span className="absolute -top-10 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">Zoom Mode</span>}
                        </button>
                    </div>

                    {/* Properties Panel (Sidebar on Desktop, Bottom Sheet on Mobile) */}
                    {selectedId && patches.find(p => p.id === selectedId) && (
                        <>
                            {isMobile && (
                                <div className="fixed inset-0 bg-black/50 z-40 backdrop-blur-sm" onClick={() => setSelectedId(null)} />
                            )}
                            <div className={`
                                ${isMobile
                                    ? 'fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 rounded-t-2xl max-h-[60vh]'
                                    : 'absolute right-0 top-0 bottom-0 w-80 border-l border-white/10'
                                }
                                bg-[#1a1a1a] p-6 shadow-xl overflow-y-auto
                            `}>
                                <PropertiesPanel
                                    patch={patches.find(p => p.id === selectedId)}
                                    stageRef={stageRef}
                                    onUpdate={(upd) => setPatches(ps => ps.map(p => p.id === selectedId ? { ...p, ...upd } : p))}
                                    onDelete={() => {
                                        setPatches(ps => ps.filter(p => p.id !== selectedId));
                                        setSelectedId(null);
                                    }}
                                />
                            </div>
                        </>
                    )}

                </div>

            </div>

            {/* Hidden Offscreen PDF Rendering */}
            <div className="fixed top-0 left-[200vw] pointer-events-none opacity-0">
                <Document file={file} onLoadSuccess={({ numPages }) => setNumPages(numPages)}>
                    {Array.from(new Array(numPages), (_, i) => i + 1).map((pageNum) => (
                        <Page key={pageNum} pageNumber={pageNum} scale={pdfScale}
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

            {/* Admin Panel */}
            {userIsAdmin && (
                <AdminPanel onClose={() => setShowAdminPanel(false)} />
            )}

            {/* Pricing Modal */}
            <PricingModal
                isOpen={showPricing}
                onClose={() => setShowPricing(false)}
            />

            {/* Transaction History Modal */}
            <TransactionHistoryModal
                isOpen={showHistory}
                onClose={() => setShowHistory(false)}
                userEmail={user?.email}
            />
            {/* Global Toast Notification */}
            {toast && (
                <Toast
                    message={toast.message}
                    type={toast.type}
                    onClose={() => setToast(null)}
                />
            )}
        </div>
    );
}


// Side Components
function PromptPopup({ onSubmit, onCancel, isGenerating, imageData }) {
    const [prompt, setPrompt] = useState('');

    // Handle keyboard events specifically for the textarea
    const handleTextareaKeyDown = (e) => {
        // Always allow default behavior for textarea
        e.stopPropagation();
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-4" onClick={(e) => e.stopPropagation()}>
            <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
                <div className="aspect-video bg-black flex items-center justify-center p-4">
                    <img src={imageData} className="max-h-full rounded shadow-lg" alt="Capture" />
                </div>
                <div className="p-6">
                    <textarea
                        value={prompt}
                        onChange={e => setPrompt(e.target.value)}
                        onKeyDown={handleTextareaKeyDown}
                        placeholder="Describe what you want to generate..."
                        className="w-full bg-black rounded-xl p-4 border border-white/10 mb-4 focus:border-white outline-none h-24 resize-none text-sm"
                        autoFocus
                    />
                    <div className="flex gap-4">
                        <button onClick={onCancel} className="flex-1 py-2.5 bg-white/5 rounded-xl hover:bg-white/10 text-sm font-medium">Cancel</button>
                        <button onClick={() => onSubmit(prompt)} disabled={!prompt || isGenerating}
                            className="flex-1 py-2.5 bg-white hover:bg-neutral-200 rounded-xl flex items-center justify-center gap-2 text-sm font-bold text-black transition-colors">
                            {isGenerating ? <Loader2 className="animate-spin" size={16} /> : "Generate Patch"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

function PropertiesPanel({ patch, stageRef, onUpdate, onDelete }) {
    // Use refs to track current values without causing re-renders
    const valuesRef = useRef({
        opacity: patch.opacity ?? 1,
        brightness: patch.brightness ?? 100,
        contrast: patch.contrast ?? 100,
        blur: patch.blur ?? 0,
        noise: patch.noise ?? 0,
    });

    const isDraggingRef = useRef(false);
    const displayRefs = useRef({});

    // Imperative slider update that directly manipulates Konva nodes
    const handleSliderInput = useCallback((effect, val) => {
        // Store value in ref
        valuesRef.current[effect] = val;

        // Update display text immediately
        if (displayRefs.current[effect]) {
            if (effect === 'opacity') {
                displayRefs.current[effect].textContent = `${Math.round(val * 100)}%`;
            } else if (effect === 'noise') {
                displayRefs.current[effect].textContent = val.toFixed(2);
            } else {
                displayRefs.current[effect].textContent = Math.round(val);
            }
        }

        if (!stageRef.current) return;

        const stage = stageRef.current;
        const node = stage.findOne(`.patch-${patch.id}`);

        if (node) {
            // Update the Konva node directly (Instant visual feedback)
            if (effect === 'opacity') node.opacity(val);
            if (effect === 'brightness') node.brightness((val - 100) / 100);
            if (effect === 'contrast') node.contrast((val - 100) / 100);
            if (effect === 'blur') node.blurRadius(val);
            if (effect === 'noise') node.noise(val);

            // Request a redraw of the layer only
            node.getLayer().batchDraw();
        }
    }, [patch.id, stageRef]);

    // Only update React state when dragging ends
    const handleSliderChange = useCallback((effect, val) => {
        if (!isDraggingRef.current) {
            onUpdate({ [effect]: val });
        }
    }, [onUpdate]);

    const Row = ({ label, children }) => (
        <div className="mb-6 last:mb-0">
            <label className="text-[10px] text-neutral-500 uppercase font-bold tracking-widest block mb-2">{label}</label>
            {children}
        </div>
    );

    const opacityPercent = Math.round((patch.opacity ?? 1) * 100);

    return (
        <div>
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
                <h2 className="text-sm font-bold text-white tracking-tight">PROPERTIES</h2>
                <button
                    onClick={onDelete}
                    className="px-3 py-1.5 bg-red-600/10 hover:bg-red-600/20 border border-red-600/30 rounded-lg text-xs text-red-400 transition-colors flex items-center gap-1.5"
                    title="Delete patch"
                >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Delete
                </button>
            </div>

            <Row label="Opacity">
                <div className="flex items-center gap-3">
                    <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        defaultValue={patch.opacity ?? 1}
                        onMouseDown={() => isDraggingRef.current = true}
                        onMouseUp={() => {
                            isDraggingRef.current = false;
                            onUpdate({ opacity: valuesRef.current.opacity });
                        }}
                        onTouchStart={() => isDraggingRef.current = true}
                        onTouchEnd={() => {
                            isDraggingRef.current = false;
                            onUpdate({ opacity: valuesRef.current.opacity });
                        }}
                        onInput={(e) => {
                            const val = Number(e.target.value);
                            // Update gradient immediately via style
                            e.target.style.background = `linear-gradient(to right, #6366f1 0%, #6366f1 ${val * 100}%, #404040 ${val * 100}%, #404040 100%)`;
                            handleSliderInput('opacity', val);
                        }}
                        className="flex-1 h-3 bg-neutral-700 rounded-full appearance-none cursor-pointer focus:outline-none slider-thumb slider-track"
                        style={{
                            background: `linear-gradient(to right, #6366f1 0%, #6366f1 ${opacityPercent}%, #404040 ${opacityPercent}%, #404040 100%)`
                        }}
                    />
                    <span
                        ref={el => displayRefs.current.opacity = el}
                        className="w-8 text-right text-xs text-neutral-400"
                    >
                        {opacityPercent}%
                    </span>
                </div>
            </Row>

            <Row label="Blend Mode">
                <select value={patch.blendMode ?? 'normal'} onChange={e => onUpdate({ blendMode: e.target.value })}
                    className="w-full bg-neutral-800 rounded-lg p-2.5 text-xs border border-neutral-700 text-neutral-300 outline-none focus:border-white transition-colors">
                    {['normal', 'multiply', 'screen', 'overlay', 'darken', 'difference', 'lighten'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}
                </select>
            </Row>

            <Row label="Effects">
                <div className="space-y-4">
                    {['brightness', 'contrast', 'blur', 'noise'].map(effect => {
                        let min = 0, max = 200, def = 100;
                        if (effect === 'blur') { max = 20; def = 0; }
                        if (effect === 'noise') { max = 1; def = 0; }

                        const val = patch[effect] ?? def;

                        return (
                            <div key={effect} className="space-y-1">
                                <div className="flex justify-between text-[10px] text-neutral-400 capitalize">
                                    <span>{effect}</span>
                                    <span ref={el => displayRefs.current[effect] = el}>
                                        {effect === 'noise' ? val.toFixed(2) : Math.round(val)}
                                    </span>
                                </div>
                                <input
                                    type="range"
                                    min={min}
                                    max={max}
                                    step={effect === 'noise' ? 0.05 : 1}
                                    defaultValue={val}
                                    onMouseDown={() => isDraggingRef.current = true}
                                    onMouseUp={() => {
                                        isDraggingRef.current = false;
                                        onUpdate({ [effect]: valuesRef.current[effect] });
                                    }}
                                    onTouchStart={() => isDraggingRef.current = true}
                                    onTouchEnd={() => {
                                        isDraggingRef.current = false;
                                        onUpdate({ [effect]: valuesRef.current[effect] });
                                    }}
                                    onInput={(e) => {
                                        const val = Number(e.target.value);
                                        const percent = ((val - min) / (max - min)) * 100;
                                        // Update gradient immediately via style
                                        e.target.style.background = `linear-gradient(to right, #6366f1 0%, #6366f1 ${percent}%, #404040 ${percent}%, #404040 100%)`;
                                        handleSliderInput(effect, val);
                                    }}
                                    className="w-full h-2 bg-neutral-700 rounded-full appearance-none cursor-pointer focus:outline-none slider-thumb slider-track"
                                    style={{
                                        background: `linear-gradient(to right, #6366f1 0%, #6366f1 ${((val - min) / (max - min)) * 100}%, #404040 ${((val - min) / (max - min)) * 100}%, #404040 100%)`
                                    }}
                                />
                            </div>
                        );
                    })}
                </div>
            </Row>

            <div className="mt-8 pt-6 border-t border-white/5">
                <p className="text-[10px] text-neutral-600 leading-relaxed">
                    Adjust layer properties to blend patches seamlessly with the document.
                </p>
            </div>
        </div>
    );
}