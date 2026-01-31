// --- Moveable Patch Component ---
import { useState, useRef, useEffect } from "react";
import Moveable from "react-moveable";
import { Trash2 } from "lucide-react";

export default function MoveablePatch({ patch, renderScale, scale, onUpdate, onDelete, isActive, onSelect }) {
    const targetRef = useRef(null);
    const moveableRef = useRef(null);
    const [dragState, setDragState] = useState({ x: 0, y: 0, rotation: 0 });

    const filters = patch.filters || {
        opacity: 100,
        brightness: 100,
        contrast: 100,
        blur: 0,
        noise: 0,
        feather: 0,
        blendMode: 'normal'
    };

    // noise pattern base64 (tiny transparent noise)
    const noiseBg = `data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='1'/%3E%3C/svg%3E`;

    // Mask for feathering
    // We use a gradient mask to fade the edges
    const feather = filters.feather || 0;
    const maskImage = feather > 0
        ? `linear-gradient(to right, transparent, black ${feather}px, black calc(100% - ${feather}px), transparent), linear-gradient(to bottom, transparent, black ${feather}px, black calc(100% - ${feather}px), transparent)`
        : 'none';
    const maskComposite = feather > 0 ? 'intersect' : 'add'; // 'intersect' is needed to combine x/y gradients, usually requires -webkit- prefix


    return (
        <>
            <div
                ref={targetRef}
                className={`absolute z-10 group/patch cursor-move ${isActive ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-transparent' : ''}`}
                style={{
                    left: patch.x * renderScale,
                    top: patch.y * renderScale,
                    width: patch.width * renderScale,
                    height: patch.height * renderScale,
                    transform: `translate(${dragState.x}px, ${dragState.y}px) rotate(${(patch.rotation || 0) + dragState.rotation}deg)`,
                    transformOrigin: 'center center',
                    opacity: filters.opacity / 100,
                    filter: `brightness(${filters.brightness}%) contrast(${filters.contrast}%) blur(${filters.blur}px)`,
                    mixBlendMode: filters.blendMode || 'normal',
                    WebkitMaskImage: maskImage,
                    maskImage: maskImage,
                    WebkitMaskComposite: 'source-in', // Chrome
                    maskComposite: 'intersect',       // Standard
                }}
                onClick={(e) => {
                    e.stopPropagation();
                    onSelect(patch.id);
                }}
            >
                <img src={patch.image} className="w-full h-full object-cover pointer-events-none" draggable={false} alt="Patch" />

                {/* Noise Overlay */}
                {filters.noise > 0 && (
                    <div
                        className="absolute inset-0 pointer-events-none mix-blend-overlay"
                        style={{
                            backgroundImage: `url("${noiseBg}")`,
                            opacity: filters.noise / 100,
                            backgroundSize: '100px 100px'
                        }}
                    />
                )}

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

            {isActive && (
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
                    onClickOutside={() => onSelect(null)}
                />
            )}
        </>
    );
}
