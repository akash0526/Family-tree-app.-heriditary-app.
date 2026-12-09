import React from 'react';
import { computeLayout } from '../lib/layout';
import PersonNode from './PersonNode';

/* Renders the whole family tree: SVG connector lines underneath,
   person cards on top, inside a zoomable/scrollable canvas. */
export default function TreeView({ people, relationships, selectedId, onOpen, zoom }) {
  const layout = React.useMemo(
    () => computeLayout(people, relationships),
    [people, relationships]
  );

  if (!people.length) return null;

  return (
    <div className="canvas-viewport">
      <div
        className="canvas-sizer"
        style={{
          width: layout.width * zoom,
          height: layout.height * zoom,
          minWidth: '100%',
          minHeight: '100%',
        }}
      >
        <div
          className="canvas"
          style={{
            width: layout.width,
            height: layout.height,
            transform: `scale(${zoom})`,
          }}
        >
          <svg
            className="edges"
            width={layout.width}
            height={layout.height}
            aria-hidden="true"
          >
            {layout.edges.map((e) => (
              <path
                key={e.key}
                d={e.d}
                className={`edge edge--${e.kind}`}
                fill="none"
              />
            ))}
          </svg>
          {layout.nodes.map((node) => (
            <PersonNode
              key={node.id}
              node={node}
              selected={node.id === selectedId}
              onOpen={onOpen}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
