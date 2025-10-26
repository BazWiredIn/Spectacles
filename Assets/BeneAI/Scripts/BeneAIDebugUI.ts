import { BeneAIConfig } from "./Config";
import { ConnectionState } from "./BeneAIWebSocketClient";

/**
 * BeneAI Debug UI
 *
 * Displays debug information and connection status in the AR view.
 * Shows: connection status, FPS counter, emotion results, coaching advice.
 */

@component
export class BeneAIDebugUI extends BaseScriptComponent {
    // UI Text components (assign in Inspector)
    @input
    connectionStatusText: Text | null = null;

    @input
    fpsText: Text | null = null;

    @input
    emotionText: Text | null = null;

    @input
    coachingText: Text | null = null;

    @input
    statsText: Text | null = null;

    @input
    transcriptText: Text | null = null;

    // UI update timing
    private updateTimer: number = 0;
    private updateInterval: number = BeneAIConfig.UI_UPDATE_INTERVAL_MS / 1000; // Convert to seconds

    // State tracking
    private connectionState: ConnectionState = ConnectionState.Disconnected;
    private lastEmotion: string = "None";
    private lastConfidence: number = 0;
    private lastInvestorState: string = "Unknown";
    private lastCoachingAdvice: string = "";
    private currentFPS: number = 0;
    private framesSent: number = 0;
    private messagesReceived: number = 0;
    private lastTranscript: string = "";

    // Colors for connection states
    private readonly COLOR_CONNECTED = new vec4(0, 1, 0, 1); // Green
    private readonly COLOR_CONNECTING = new vec4(1, 1, 0, 1); // Yellow
    private readonly COLOR_RECONNECTING = new vec4(1, 0.5, 0, 1); // Orange
    private readonly COLOR_DISCONNECTED = new vec4(0.5, 0.5, 0.5, 1); // Gray
    private readonly COLOR_FAILED = new vec4(1, 0, 0, 1); // Red

    onAwake() {
        BeneAIConfig.log("DebugUI", "Initializing debug UI...");

        if (!BeneAIConfig.ENABLE_DEBUG_UI) {
            BeneAIConfig.log("DebugUI", "Debug UI disabled in config");
            this.enabled = false;
            return;
        }

        // Set up update loop
        this.createEvent("UpdateEvent").bind(() => {
            this.update();
        });

        // Initialize UI
        this.updateConnectionStatus();
        this.updateFPS();
        this.updateEmotion();
        this.updateCoaching();
        this.updateStats();
        this.updateTranscript();

        BeneAIConfig.log("DebugUI", "Debug UI initialized");
    }

    /**
     * Update loop
     */
    private update(): void {
        const deltaTime = getDeltaTime();
        this.updateTimer += deltaTime;

        if (this.updateTimer >= this.updateInterval) {
            this.updateAllUI();
            this.updateTimer = 0;
        }
    }

    /**
     * Update all UI elements
     */
    private updateAllUI(): void {
        this.updateConnectionStatus();
        this.updateFPS();
        this.updateEmotion();
        this.updateCoaching();
        this.updateStats();
        this.updateTranscript();
    }

    /**
     * Update connection status display
     */
    private updateConnectionStatus(): void {
        if (!this.connectionStatusText || !BeneAIConfig.SHOW_CONNECTION_STATUS) {
            return;
        }

        let statusText = "";
        let statusColor = this.COLOR_DISCONNECTED;

        switch (this.connectionState) {
            case ConnectionState.Connected:
                statusText = "🟢 Connected";
                statusColor = this.COLOR_CONNECTED;
                break;
            case ConnectionState.Connecting:
                statusText = "🟡 Connecting...";
                statusColor = this.COLOR_CONNECTING;
                break;
            case ConnectionState.Reconnecting:
                statusText = "🟠 Reconnecting...";
                statusColor = this.COLOR_RECONNECTING;
                break;
            case ConnectionState.Disconnected:
                statusText = "⚪ Disconnected";
                statusColor = this.COLOR_DISCONNECTED;
                break;
            case ConnectionState.Failed:
                statusText = "🔴 Failed";
                statusColor = this.COLOR_FAILED;
                break;
        }

        if (this.connectionStatusText) {
            this.connectionStatusText.text = statusText;
            this.connectionStatusText.textFill.color = statusColor;
        }
    }

    /**
     * Update FPS counter
     */
    private updateFPS(): void {
        if (!this.fpsText || !BeneAIConfig.SHOW_FPS_COUNTER) {
            return;
        }

        this.fpsText.text = `FPS: ${this.currentFPS.toFixed(2)}`;
    }

    /**
     * Update emotion display
     */
    private updateEmotion(): void {
        if (!this.emotionText || !BeneAIConfig.SHOW_LAST_EMOTION) {
            return;
        }

        if (this.lastEmotion === "None") {
            this.emotionText.text = "Emotion: Waiting...";
        } else {
            const confidencePercent = (this.lastConfidence * 100).toFixed(1);
            this.emotionText.text = `${this.lastEmotion} (${confidencePercent}%)\nState: ${this.lastInvestorState}`;
        }
    }

    /**
     * Update coaching advice display
     */
    private updateCoaching(): void {
        if (!this.coachingText) {
            return;
        }

        if (this.lastCoachingAdvice.length > 0) {
            this.coachingText.text = `💡 ${this.lastCoachingAdvice}`;
        } else {
            this.coachingText.text = "💡 Waiting for coaching...";
        }
    }

    /**
     * Update stats display
     */
    private updateStats(): void {
        if (!this.statsText) {
            return;
        }

        this.statsText.text = `Sent: ${this.framesSent} | Received: ${this.messagesReceived}`;
    }

    /**
     * Update transcript display
     */
    private updateTranscript(): void {
        if (!this.transcriptText) {
            return;
        }

        if (this.lastTranscript.length > 0) {
            // Limit display length
            const maxLength = 100;
            let displayText = this.lastTranscript;
            if (displayText.length > maxLength) {
                displayText = "..." + displayText.substring(displayText.length - maxLength);
            }
            this.transcriptText.text = `"${displayText}"`;
        } else {
            this.transcriptText.text = "Listening...";
        }
    }

    /**
     * Set connection state
     */
    public setConnectionState(state: ConnectionState): void {
        if (this.connectionState !== state) {
            this.connectionState = state;
            BeneAIConfig.log("DebugUI", `Connection state: ${state}`);
            this.updateConnectionStatus();
        }
    }

    /**
     * Set emotion result
     */
    public setEmotion(emotion: string, confidence: number, investorState: string): void {
        this.lastEmotion = emotion;
        this.lastConfidence = confidence;
        this.lastInvestorState = investorState;
        this.updateEmotion();
    }

    /**
     * Set coaching advice
     */
    public setCoachingAdvice(advice: string): void {
        this.lastCoachingAdvice = advice;
        this.updateCoaching();
    }

    /**
     * Set FPS
     */
    public setFPS(fps: number): void {
        this.currentFPS = fps;
        this.updateFPS();
    }

    /**
     * Set statistics
     */
    public setStats(framesSent: number, messagesReceived: number): void {
        this.framesSent = framesSent;
        this.messagesReceived = messagesReceived;
        this.updateStats();
    }

    /**
     * Set transcript
     */
    public setTranscript(transcript: string): void {
        this.lastTranscript = transcript;
        this.updateTranscript();
    }

    /**
     * Show success message
     */
    public showSuccess(message: string): void {
        BeneAIConfig.log("DebugUI", `✅ ${message}`);
    }

    /**
     * Show error message
     */
    public showError(message: string): void {
        BeneAIConfig.log("DebugUI", `❌ ${message}`, true);
    }

    /**
     * Clear all displays
     */
    public clear(): void {
        this.lastEmotion = "None";
        this.lastConfidence = 0;
        this.lastInvestorState = "Unknown";
        this.lastCoachingAdvice = "";
        this.currentFPS = 0;
        this.framesSent = 0;
        this.messagesReceived = 0;
        this.lastTranscript = "";
        this.updateAllUI();
    }
}
