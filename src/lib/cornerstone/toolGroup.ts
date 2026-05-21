import { getCornerstone } from './bootstrap';

export const VIEWER_TOOL_GROUP_ID = 'web-segm-viewer-tools';

let toolGroupPromise: Promise<void> | null = null;

/**
 * Idempotently create the viewer's tool group and bind the standard
 * interactions: left-drag = pan, middle-drag = zoom, right-drag = window/level,
 * wheel = stack scroll.
 *
 * The annotation tools added in Phase 3 will rebind left-drag to whichever
 * tool is currently active.
 */
export async function ensureViewerToolGroup(): Promise<void> {
  if (toolGroupPromise) return toolGroupPromise;
  toolGroupPromise = (async () => {
    const { csTools } = await getCornerstone();
    const { ToolGroupManager, PanTool, ZoomTool, WindowLevelTool, StackScrollMouseWheelTool, Enums } = csTools as any;

    if (ToolGroupManager.getToolGroup(VIEWER_TOOL_GROUP_ID)) return;

    // Tools have to be registered globally before they can be added to a group.
    const ensureTool = (Tool: any) => {
      try { csTools.addTool(Tool); } catch { /* already added */ }
    };
    ensureTool(PanTool);
    ensureTool(ZoomTool);
    ensureTool(WindowLevelTool);
    if (StackScrollMouseWheelTool) ensureTool(StackScrollMouseWheelTool);

    const tg = ToolGroupManager.createToolGroup(VIEWER_TOOL_GROUP_ID);
    if (!tg) return;

    tg.addTool(PanTool.toolName);
    tg.addTool(ZoomTool.toolName);
    tg.addTool(WindowLevelTool.toolName);
    if (StackScrollMouseWheelTool) tg.addTool(StackScrollMouseWheelTool.toolName);

    const Mouse = Enums.MouseBindings;

    tg.setToolActive(WindowLevelTool.toolName, { bindings: [{ mouseButton: Mouse.Secondary }] }); // right-drag
    tg.setToolActive(PanTool.toolName, { bindings: [{ mouseButton: Mouse.Auxiliary }] }); // middle-drag
    tg.setToolActive(ZoomTool.toolName, { bindings: [{ mouseButton: Mouse.Primary, modifierKey: Enums.KeyboardBindings.Ctrl }] }); // ctrl+left-drag
    if (StackScrollMouseWheelTool) tg.setToolActive(StackScrollMouseWheelTool.toolName);
  })();
  return toolGroupPromise;
}
