import type { WebviewMessage } from "@/dashboard/protocol";

type VsCodeApi = { postMessage: (message: WebviewMessage) => void };

declare function acquireVsCodeApi(): VsCodeApi;

const api = acquireVsCodeApi();

/** Sends a message to the extension. */
export const postMessage = (message: WebviewMessage): void => {
  api.postMessage(message);
};
