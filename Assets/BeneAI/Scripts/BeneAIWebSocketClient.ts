import { BeneAIConfig } from "./Config";
import { BeneAIComponents } from "./BeneAIComponentManager";

/**
 * BeneAI WebSocket Client
 *
 * Manages WebSocket connection to BeneAI backend for sending frames
 * and transcripts, and receiving emotion analysis results.
 */

export enum ConnectionState {
    Disconnected = "Disconnected",
    Connecting = "Connecting",
    Connected = "Connected",
    Reconnecting = "Reconnecting",
    Failed = "Failed"
}

export interface EmotionResult {
    detected: boolean;
    emotion: string;
    confidence: number;
    investor_state: string;
    all_emotions: { [key: string]: number };
    top_emotions: Array<{ name: string; score: number }>;
    timestamp: number;
}

export interface CoachingAdvice {
    context: string;
    coaching_advice: string;
    investor_state: string;
    timestamp: number;
}

@component
export class BeneAIWebSocketClient extends BaseScriptComponent {
    private internetModule!: InternetModule;
    private webSocket: WebSocket | null = null;

    // Connection state
    private connectionState: ConnectionState = ConnectionState.Disconnected;
    private reconnectAttempts: number = 0;
    private reconnectTimer: number = 0;
    private isManualDisconnect: boolean = false;

    // Ping/Pong for keep-alive
    private lastPingTime: number = 0;
    private pingInterval: number = BeneAIConfig.PING_INTERVAL_MS / 1000; // Convert to seconds

    // Statistics
    private framesSent: number = 0;
    private messagesReceived: number = 0;
    private connectionStartTime: number = 0;

    // Event callbacks
    public onConnectionStateChanged: ((state: ConnectionState) => void) | null = null;
    public onEmotionResult: ((result: EmotionResult) => void) | null = null;
    public onCoachingAdvice: ((advice: CoachingAdvice) => void) | null = null;
    public onError: ((error: string) => void) | null = null;

    onAwake() {
        BeneAIConfig.log("WebSocketClient", "Initializing WebSocket client...");

        // Load Internet module (must be done in onAwake, not at class property level)
        this.internetModule = require("LensStudio:InternetModule");

        // Validate configuration
        if (!BeneAIConfig.validate()) {
            this.setConnectionState(ConnectionState.Failed);
            return;
        }

        // Set up update loop for ping and reconnection
        this.createEvent("UpdateEvent").bind(() => {
            this.update();
        });

        // Register with component manager
        BeneAIComponents.webSocketClient = this;

        BeneAIConfig.log("WebSocketClient", "WebSocket client initialized");
    }

    /**
     * Update loop for ping and reconnection logic
     */
    private update(): void {
        const deltaTime = getDeltaTime();

        // Handle reconnection timer
        if (this.connectionState === ConnectionState.Reconnecting) {
            this.reconnectTimer -= deltaTime;
            if (this.reconnectTimer <= 0) {
                this.attemptReconnect();
            }
        }

        // Send periodic ping to keep connection alive
        if (this.connectionState === ConnectionState.Connected) {
            this.lastPingTime += deltaTime;
            if (this.lastPingTime >= this.pingInterval) {
                this.sendPing();
                this.lastPingTime = 0;
            }
        }
    }

    /**
     * Connect to BeneAI backend
     */
    public connect(): void {
        if (this.connectionState === ConnectionState.Connected ||
            this.connectionState === ConnectionState.Connecting) {
            BeneAIConfig.log("WebSocketClient", "Already connected or connecting", false);
            return;
        }

        this.isManualDisconnect = false;
        this.reconnectAttempts = 0;
        this.attemptConnection();
    }

    /**
     * Attempt WebSocket connection
     */
    private attemptConnection(): void {
        try {
            BeneAIConfig.log("WebSocketClient", `Connecting to ${BeneAIConfig.BACKEND_WS_URL}...`);
            this.setConnectionState(ConnectionState.Connecting);

            this.webSocket = this.internetModule.createWebSocket(BeneAIConfig.BACKEND_WS_URL);
            this.webSocket.binaryType = 'blob';

            // Set up event handlers
            this.webSocket.onopen = (event) => {
                this.onOpen(event);
            };

            this.webSocket.onmessage = (message) => {
                this.onMessage(message);
            };

            this.webSocket.onerror = (event) => {
                this.onErrorEvent(event);
            };

            this.webSocket.onclose = (event) => {
                this.onClose(event);
            };

        } catch (error) {
            BeneAIConfig.log("WebSocketClient", `Connection failed: ${error}`, true);
            this.setConnectionState(ConnectionState.Failed);
            this.scheduleReconnect();
        }
    }

    /**
     * WebSocket opened successfully
     */
    private onOpen(event: any): void {
        BeneAIConfig.log("WebSocketClient", "✅ WebSocket connection established successfully!");
        this.setConnectionState(ConnectionState.Connected);
        this.reconnectAttempts = 0;
        this.connectionStartTime = getTime();

        // Send initial handshake
        this.sendHandshake();
    }

    /**
     * Send initial handshake to identify as Spectacles client
     */
    private sendHandshake(): void {
        const handshake = {
            type: "handshake",
            client_type: BeneAIConfig.CLIENT_TYPE,
            client_version: BeneAIConfig.CLIENT_VERSION,
            timestamp: Date.now()
        };

        this.sendMessage(handshake);
        BeneAIConfig.log("WebSocketClient", `Sent handshake: client_type=${BeneAIConfig.CLIENT_TYPE}`);
    }

    /**
     * Handle incoming WebSocket message
     */
    private onMessage(message: any): void {
        try {
            this.messagesReceived++;

            let data: any;
            if (typeof message.data === 'string') {
                data = JSON.parse(message.data);
            } else {
                data = message.data;
            }

            const messageType = data.type;
            BeneAIConfig.log("WebSocketClient", `Received message: type=${messageType}`);

            // Route message based on type
            switch (messageType) {
                case BeneAIConfig.MSG_TYPE_CONNECTION:
                    this.handleConnectionMessage(data);
                    break;

                case BeneAIConfig.MSG_TYPE_EMOTION_RESULT:
                    this.handleEmotionResult(data);
                    break;

                case BeneAIConfig.MSG_TYPE_LLM_UPDATE:
                    this.handleCoachingAdvice(data);
                    break;

                case BeneAIConfig.MSG_TYPE_PONG:
                    BeneAIConfig.log("WebSocketClient", "Received pong from server");
                    break;

                case BeneAIConfig.MSG_TYPE_ERROR:
                    this.handleError(data);
                    break;

                default:
                    BeneAIConfig.log("WebSocketClient", `Unknown message type: ${messageType}`);
            }

        } catch (error) {
            BeneAIConfig.log("WebSocketClient", `Error parsing message: ${error}`, true);
        }
    }

    /**
     * Handle connection confirmation message
     */
    private handleConnectionMessage(data: any): void {
        BeneAIConfig.log("WebSocketClient", `Server connection confirmed: ${data.message}`);
        if (data.server_version) {
            BeneAIConfig.log("WebSocketClient", `Server version: ${data.server_version}`);
        }
    }

    /**
     * Handle emotion result from backend
     */
    private handleEmotionResult(data: any): void {
        const result: EmotionResult = {
            detected: data.detected || false,
            emotion: data.emotion || "unknown",
            confidence: data.confidence || 0,
            investor_state: data.investor_state || "unknown",
            all_emotions: data.all_emotions || {},
            top_emotions: data.top_emotions || [],
            timestamp: data.timestamp || Date.now()
        };

        BeneAIConfig.log("WebSocketClient",
            `Emotion detected: ${result.emotion} (${(result.confidence * 100).toFixed(1)}%) - State: ${result.investor_state}`);

        if (this.onEmotionResult) {
            this.onEmotionResult(result);
        }
    }

    /**
     * Handle coaching advice from LLM
     */
    private handleCoachingAdvice(data: any): void {
        const advice: CoachingAdvice = {
            context: data.context || "",
            coaching_advice: data.coaching_advice || "",
            investor_state: data.investor_state || "unknown",
            timestamp: data.timestamp || Date.now()
        };

        BeneAIConfig.log("WebSocketClient", `Coaching advice received: "${advice.coaching_advice}"`);

        if (this.onCoachingAdvice) {
            this.onCoachingAdvice(advice);
        }
    }

    /**
     * Handle error message from server
     */
    private handleError(data: any): void {
        const errorMsg = data.message || "Unknown error";
        BeneAIConfig.log("WebSocketClient", `Server error: ${errorMsg}`, true);

        if (this.onError) {
            this.onError(errorMsg);
        }
    }

    /**
     * WebSocket error occurred
     */
    private onErrorEvent(event: any): void {
        BeneAIConfig.log("WebSocketClient", `WebSocket error occurred: ${JSON.stringify(event)}`, true);

        if (this.onError) {
            this.onError("WebSocket connection error");
        }
    }

    /**
     * WebSocket closed
     */
    private onClose(event: any): void {
        BeneAIConfig.log("WebSocketClient", `WebSocket connection closed. Code: ${event.code}, Reason: ${event.reason}`);

        if (this.connectionState === ConnectionState.Connected) {
            this.setConnectionState(ConnectionState.Disconnected);
        }

        // Attempt reconnection unless manually disconnected
        if (!this.isManualDisconnect) {
            this.scheduleReconnect();
        }
    }

    /**
     * Schedule reconnection attempt
     */
    private scheduleReconnect(): void {
        if (this.reconnectAttempts >= BeneAIConfig.MAX_RECONNECT_ATTEMPTS) {
            BeneAIConfig.log("WebSocketClient", "Max reconnection attempts reached. Giving up.", true);
            this.setConnectionState(ConnectionState.Failed);
            return;
        }

        this.reconnectAttempts++;
        this.reconnectTimer = BeneAIConfig.RECONNECT_DELAY_MS / 1000; // Convert to seconds
        this.setConnectionState(ConnectionState.Reconnecting);

        BeneAIConfig.log("WebSocketClient",
            `Scheduling reconnection attempt ${this.reconnectAttempts}/${BeneAIConfig.MAX_RECONNECT_ATTEMPTS} in ${BeneAIConfig.RECONNECT_DELAY_MS}ms`);
    }

    /**
     * Attempt reconnection
     */
    private attemptReconnect(): void {
        BeneAIConfig.log("WebSocketClient", `Attempting reconnection (attempt ${this.reconnectAttempts})...`);
        this.attemptConnection();
    }

    /**
     * Send frame and transcript to backend
     */
    public sendFrame(frameBase64: string, transcript: string, timestamp: number): boolean {
        if (this.connectionState !== ConnectionState.Connected) {
            BeneAIConfig.log("WebSocketClient", "Cannot send frame: not connected", true);
            return false;
        }

        const message = {
            type: BeneAIConfig.MSG_TYPE_SPECTACLES_FRAME,
            frame: frameBase64,
            transcript: transcript,
            timestamp: timestamp,
            client_type: BeneAIConfig.CLIENT_TYPE
        };

        const sent = this.sendMessage(message);
        if (sent) {
            this.framesSent++;
            BeneAIConfig.log("WebSocketClient",
                `✅ Frame sent successfully (#${this.framesSent}) with transcript: "${transcript.substring(0, 50)}${transcript.length > 50 ? '...' : ''}"`);
        }

        return sent;
    }

    /**
     * Send ping to keep connection alive
     */
    private sendPing(): void {
        const message = {
            type: BeneAIConfig.MSG_TYPE_PING,
            timestamp: Date.now()
        };

        if (this.sendMessage(message)) {
            BeneAIConfig.log("WebSocketClient", "Sent ping to server");
        }
    }

    /**
     * Send generic message through WebSocket
     */
    private sendMessage(messageObj: any): boolean {
        if (!this.webSocket || this.connectionState !== ConnectionState.Connected) {
            BeneAIConfig.log("WebSocketClient", "Cannot send message: not connected", true);
            return false;
        }

        try {
            const message = JSON.stringify(messageObj);
            this.webSocket.send(message);
            return true;
        } catch (error) {
            BeneAIConfig.log("WebSocketClient", `Failed to send message: ${error}`, true);
            return false;
        }
    }

    /**
     * Disconnect from backend
     */
    public disconnect(): void {
        BeneAIConfig.log("WebSocketClient", "Disconnecting from backend...");
        this.isManualDisconnect = true;

        if (this.webSocket) {
            try {
                this.webSocket.close();
            } catch (error) {
                BeneAIConfig.log("WebSocketClient", `Error during disconnect: ${error}`, true);
            }
            this.webSocket = null;
        }

        this.setConnectionState(ConnectionState.Disconnected);
    }

    /**
     * Set connection state and trigger callback
     */
    private setConnectionState(state: ConnectionState): void {
        if (this.connectionState !== state) {
            this.connectionState = state;
            BeneAIConfig.log("WebSocketClient", `Connection state changed: ${state}`);

            if (this.onConnectionStateChanged) {
                this.onConnectionStateChanged(state);
            }
        }
    }

    /**
     * Get current connection state
     */
    public getConnectionState(): ConnectionState {
        return this.connectionState;
    }

    /**
     * Get connection statistics
     */
    public getStats(): { framesSent: number; messagesReceived: number; uptime: number } {
        const uptime = this.connectionState === ConnectionState.Connected
            ? getTime() - this.connectionStartTime
            : 0;

        return {
            framesSent: this.framesSent,
            messagesReceived: this.messagesReceived,
            uptime: uptime
        };
    }

    /**
     * Check if connected
     */
    public isConnected(): boolean {
        return this.connectionState === ConnectionState.Connected;
    }
}
