/**
 * Internal placeholder used by the gateway input builders when a user's
 * message body is empty. The placeholder is fed to the LLM so providers do
 * not reject empty user content; the display layer must treat it as truly
 * empty so it never leaks into the chat UI.
 *
 * Centralising the constant keeps the producers
 * (`GatewayAgentInputBuilder`, `buildGatewayScopedUserMessage`) and the
 * display-layer guard (`stripGatewayPrefix`) tied to a single source of
 * truth.
 */
export const GATEWAY_EMPTY_BODY_PLACEHOLDER = '(empty message)';
