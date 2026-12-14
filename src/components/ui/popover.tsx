import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";

import { cn } from "@/lib/utils";

const Popover = PopoverPrimitive.Root;

const PopoverTrigger = PopoverPrimitive.Trigger;

const PopoverAnchor = PopoverPrimitive.Anchor;

type PopoverContentProps = React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content> & {
  /** Desfoca o resto da tela enquanto o popover está aberto (padrão: sim). */
  overlay?: boolean;
  /** Mostra uma alça no topo para arrastar o popover pela tela. */
  draggable?: boolean;
};

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  PopoverContentProps
>(
  (
    {
      className,
      align = "center",
      sideOffset = 4,
      overlay = true,
      draggable = false,
      style,
      children,
      ...props
    },
    ref,
  ) => {
    const [offset, setOffset] = React.useState({ x: 0, y: 0 });
    const drag = React.useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

    function onDown(event: React.PointerEvent<HTMLDivElement>) {
      drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    function onMove(event: React.PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      if (!start) return;
      setOffset({
        x: start.ox + event.clientX - start.x,
        y: start.oy + event.clientY - start.y,
      });
    }
    function onUp(event: React.PointerEvent<HTMLDivElement>) {
      drag.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    return (
      <PopoverPrimitive.Portal>
        {/* O Portal aceita um único filho: o fundo desfocado e o popover vão juntos num contêiner. */}
        <div>
          {overlay ? (
            <div
              aria-hidden
              className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[3px] animate-in fade-in-0"
            />
          ) : null}
          <PopoverPrimitive.Content
            ref={ref}
            align={align}
            sideOffset={sideOffset}
            style={{
              ...style,
              ...(draggable ? { translate: `${offset.x}px ${offset.y}px` } : {}),
            }}
            className={cn(
              "z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-(--radix-popover-content-transform-origin)",
              className,
            )}
            {...props}
          >
            {draggable ? (
              <div
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                title="Arraste para mover"
                aria-label="Arraste para mover"
                className="-mx-4 -mt-4 mb-2 flex cursor-grab touch-none items-center justify-center py-2 active:cursor-grabbing"
              >
                <span className="h-1 w-10 rounded-full bg-muted-foreground/40" />
              </div>
            ) : null}
            {children}
          </PopoverPrimitive.Content>
        </div>
      </PopoverPrimitive.Portal>
    );
  },
);
PopoverContent.displayName = PopoverPrimitive.Content.displayName;

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor };
