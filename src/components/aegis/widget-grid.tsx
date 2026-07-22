'use client';

import { useState, useCallback, useEffect } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion, AnimatePresence } from 'framer-motion';
import { GripVertical, Expand, Shrink, X, Eye, EyeOff } from 'lucide-react';
import { useMotionPrefs } from './motion-provider';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

/**
 * Resizable + draggable widget grid — One UI 8.5 Quick Panel.
 *
 * Per master spec §6.1 (L183):
 *   "A customizable, drag-and-resize widget grid on the admin dashboard's
 *    overview page — a direct nod to One UI 8.5's resizable Quick Panel —
 *    lets each team arrange the metrics they care about."
 *
 * Implementation:
 *   - Drag handle on each panel header → reorder via @dnd-kit/sortable
 *   - Resize handle on each panel → 3 sizes (compact / normal / wide)
 *     cycling on click, persisted to localStorage
 *   - Visibility toggle → hide widgets you don't care about
 *   - Layout persisted per user (localStorage)
 *   - "Reset layout" restores defaults
 *   - Respects prefers-reduced-motion (no spring on drag)
 */

export type WidgetSize = 'compact' | 'normal' | 'wide';

export interface WidgetDef {
  id: string;
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'default' | 'destructive';
  render: () => React.ReactNode;
  defaultSize?: WidgetSize;
  defaultVisible?: boolean;
}

interface WidgetLayoutState {
  order: string[];
  sizes: Record<string, WidgetSize>;
  visible: Record<string, boolean>;
}

const SIZE_COLSPAN: Record<WidgetSize, string> = {
  compact: 'lg:col-span-1',
  normal: 'lg:col-span-2',
  wide: 'lg:col-span-3',
};

const SIZE_HEIGHT: Record<WidgetSize, string> = {
  compact: 'min-h-[260px]',
  normal: 'min-h-[320px]',
  wide: 'min-h-[380px]',
};

const SIZE_LABEL: Record<WidgetSize, string> = {
  compact: 'Compact',
  normal: 'Normal',
  wide: 'Wide',
};

const STORAGE_KEY = 'aegis.widget-layout';

function loadLayout(widgetIds: string[]): WidgetLayoutState {
  if (typeof window === 'undefined') {
    return {
      order: widgetIds,
      sizes: Object.fromEntries(widgetIds.map((id) => [id, 'normal'] as const)),
      visible: Object.fromEntries(widgetIds.map((id) => [id, true] as const)),
    };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WidgetLayoutState>;
      const order = parsed.order?.filter((id) => widgetIds.includes(id)) ?? widgetIds;
      // Add any new widget IDs that aren't in the stored order.
      for (const id of widgetIds) {
        if (!order.includes(id)) order.push(id);
      }
      return {
        order,
        sizes: { ...Object.fromEntries(widgetIds.map((id) => [id, 'normal'] as const)), ...parsed.sizes },
        visible: { ...Object.fromEntries(widgetIds.map((id) => [id, true] as const)), ...parsed.visible },
      };
    }
  } catch {
    // fall through to default
  }
  return {
    order: widgetIds,
    sizes: Object.fromEntries(widgetIds.map((id) => [id, 'normal'] as const)),
    visible: Object.fromEntries(widgetIds.map((id) => [id, true] as const)),
  };
}

export function WidgetGrid({
  widgets,
  resetLabel,
}: {
  widgets: WidgetDef[];
  resetLabel: string;
}) {
  const { reducedMotion } = useMotionPrefs();
  const [layout, setLayout] = useState<WidgetLayoutState>(() => loadLayout(widgets.map((w) => w.id)));

  // Persist on every change.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  }, [layout]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      setLayout((prev) => ({
        ...prev,
        order: arrayMove(prev.order, prev.order.indexOf(String(active.id)), prev.order.indexOf(String(over.id))),
      }));
    },
    []
  );

  const cycleSize = useCallback((id: string) => {
    setLayout((prev) => {
      const current = prev.sizes[id] ?? 'normal';
      const next: WidgetSize = current === 'compact' ? 'normal' : current === 'normal' ? 'wide' : 'compact';
      return { ...prev, sizes: { ...prev.sizes, [id]: next } };
    });
  }, []);

  const toggleVisible = useCallback((id: string) => {
    setLayout((prev) => ({ ...prev, visible: { ...prev.visible, [id]: !prev.visible[id] } }));
  }, []);

  const reset = useCallback(() => {
    setLayout({
      order: widgets.map((w) => w.id),
      sizes: Object.fromEntries(widgets.map((w) => [w.id, w.defaultSize ?? 'normal'] as const)),
      visible: Object.fromEntries(widgets.map((w) => [w.id, w.defaultVisible ?? true] as const)),
    });
  }, [widgets]);

  const visibleWidgets = layout.order
    .map((id) => widgets.find((w) => w.id === id))
    .filter((w): w is WidgetDef => !!w && layout.visible[w.id]);

  const hiddenCount = widgets.length - visibleWidgets.length;

  return (
    <div className="space-y-4">
      {/* Header with reset + hidden-widget restoration menu */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[var(--muted-foreground)]">
          Drag the <GripVertical className="size-3.5 inline" /> handle to reorder · click <Expand className="size-3.5 inline" /> to resize · layout saved per user.
        </p>
        <div className="flex items-center gap-2">
          {hiddenCount > 0 && (
            <div className="flex items-center gap-1">
              {widgets
                .filter((w) => !layout.visible[w.id])
                .map((w) => (
                  <Button
                    key={w.id}
                    variant="ghost"
                    size="sm"
                    className="rounded-full gap-2 h-8 text-xs"
                    onClick={() => toggleVisible(w.id)}
                    title={`Show ${w.title}`}
                  >
                    <EyeOff className="size-3.5" />
                    {w.title}
                  </Button>
                ))}
            </div>
          )}
          <Button variant="ghost" size="sm" className="rounded-full gap-2" onClick={reset}>
            <RotateCcw />
            {resetLabel}
          </Button>
        </div>
      </div>

      {/* The grid */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={visibleWidgets.map((w) => w.id)} strategy={verticalListSortingStrategy}>
          <div className="grid grid-cols-1 lg:grid-cols-6 gap-4">
            <AnimatePresence>
              {visibleWidgets.map((widget) => (
                <SortableWidget
                  key={widget.id}
                  widget={widget}
                  size={layout.sizes[widget.id] ?? 'normal'}
                  onCycleSize={() => cycleSize(widget.id)}
                  onHide={() => toggleVisible(widget.id)}
                  reducedMotion={reducedMotion}
                />
              ))}
            </AnimatePresence>
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}

function SortableWidget({
  widget,
  size,
  onCycleSize,
  onHide,
  reducedMotion,
}: {
  widget: WidgetDef;
  size: WidgetSize;
  onCycleSize: () => void;
  onHide: () => void;
  reducedMotion: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: widget.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    zIndex: isDragging ? 50 : undefined,
  };

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      layout={!reducedMotion}
      initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 30 }}
      className={cn(
        'surface-card p-5 flex flex-col gap-3',
        SIZE_COLSPAN[size],
        SIZE_HEIGHT[size],
        isDragging && 'shadow-[var(--shadow-pop)] ring-2 ring-[var(--primary)]'
      )}
    >
      {/* Header with drag handle + actions */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing text-[var(--muted-foreground)] hover:text-[var(--foreground)] touch-none"
            aria-label={`Drag ${widget.title}`}
          >
            <GripVertical className="size-4" />
          </button>
          <div className={cn(
            'size-9 rounded-2xl grid place-items-center shrink-0',
            widget.accent === 'destructive'
              ? 'bg-[color-mix(in_oklch,var(--destructive)_14%,transparent)] text-[var(--destructive)]'
              : 'bg-[var(--accent)] text-[var(--accent-foreground)]'
          )}>
            <widget.icon className="size-4.5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold leading-tight truncate">{widget.title}</h3>
            {widget.subtitle && <p className="text-xs text-[var(--muted-foreground)] truncate">{widget.subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 rounded-full text-xs gap-1"
            onClick={onCycleSize}
            title={`Size: ${SIZE_LABEL[size]}`}
          >
            {size === 'wide' ? <Shrink className="size-3.5" /> : <Expand className="size-3.5" />}
            <span className="hidden xl:inline">{SIZE_LABEL[size]}</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            onClick={onHide}
            aria-label={`Hide ${widget.title}`}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-hidden">{widget.render()}</div>
    </motion.div>
  );
}

// Local import to avoid circular deps at module load.
import { RotateCcw } from 'lucide-react';
