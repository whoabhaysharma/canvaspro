import { useState, useRef } from "react";
import { Maximize2 } from "lucide-react";

export default function Minimap({ containerRef, viewState, pageOrder, pageDims, onNavigate }) {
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
