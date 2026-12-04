/**
 * The technology field's worker. All of the drawing happens here, on an
 * OffscreenCanvas the page has handed over, so the main thread does nothing
 * per frame but forward a scroll position.
 */
import { createFieldHost, type FieldEvent, type FieldMessage } from "./tech-field-scene";

interface WorkerScope {
  onmessage: ((event: MessageEvent<FieldMessage>) => void) | null;
  postMessage(message: FieldEvent): void;
}

const scope = self as unknown as WorkerScope;
const handle = createFieldHost((event) => scope.postMessage(event));

scope.onmessage = (event) => handle(event.data);
