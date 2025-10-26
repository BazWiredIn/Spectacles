import { BeneAIConfig } from "./Config";
import { BeneAIComponents } from "./BeneAIComponentManager";
import type { BeneAICameraCapture } from "./BeneAICameraCapture";
import type { BeneAISpeechRecognition } from "./BeneAISpeechRecognition";
import type { BeneAIWebSocketClient } from "./BeneAIWebSocketClient";

/**
 * BeneAI Controller
 *
 * Main controller that coordinates camera capture, speech recognition,
 * and backend communication for the BeneAI integration.
 */

@component
export class BeneAIController extends BaseScriptComponent {
    // Script component references - found dynamically at runtime
    // These are set by findComponents() in onAwake()
    private cameraScript: BeneAICameraCapture | null = null;
    private speechScript: BeneAISpeechRecognition | null = null;
    private wsClientScript: BeneAIWebSocketClient | null = null;
    private debugUIScript: any = null;

    // Auto-start configuration
    @input
    autoStartOnAwake: boolean = false;  // Default to false for easier setup

    @input
    autoConnectWebSocket: boolean = true;

    // State
    private isRunning: boolean = false;
    private sessionStartTime: number = 0;

    // Transcript accumulation
    private accumulatedTranscript: string = "";

    // Component polling state
    private isWaitingForComponents: boolean = false;
    private componentCheckTimer: number = 0;
    private readonly COMPONENT_CHECK_INTERVAL: number = 0.1; // Check every 100ms

    onAwake() {
        BeneAIConfig.log("Controller", "=".repeat(60));
        BeneAIConfig.log("Controller", "BeneAI Controller Loading...");
        BeneAIConfig.log("Controller", "=".repeat(60));

        // Validate configuration
        if (!BeneAIConfig.validate()) {
            BeneAIConfig.log("Controller", "⚠️ Configuration needs attention", false);
            BeneAIConfig.log("Controller", "Please update BACKEND_WS_URL in Config.ts");
            // Continue loading - user can fix config later
        }

        // Set up update loop for component polling
        this.createEvent("UpdateEvent").bind(() => {
            this.update();
        });

        // Start polling for components to be registered
        this.isWaitingForComponents = true;
        BeneAIConfig.log("Controller", "⏳ Waiting for components to register...");
    }

    /**
     * Update loop - polls for component registration
     */
    private update(): void {
        // Poll for components to be ready
        if (this.isWaitingForComponents) {
            this.componentCheckTimer += getDeltaTime();

            if (this.componentCheckTimer >= this.COMPONENT_CHECK_INTERVAL) {
                // Check if all components are registered
                if (BeneAIComponents.allComponentsReady()) {
                    // All components are now registered!
                    this.isWaitingForComponents = false;
                    BeneAIConfig.log("Controller", "✅ All components registered!");

                    // Get component references
                    this.findComponents();

                    // Validate components
                    const componentsReady = this.validateComponents();

                    if (!componentsReady) {
                        BeneAIConfig.log("Controller", "❌ Component validation failed!", true);
                        return;
                    }

                    // Set up component callbacks
                    this.setupCallbacks();

                    BeneAIConfig.log("Controller", "✅ BeneAI Controller initialized successfully");

                    // Auto-start if configured
                    if (this.autoStartOnAwake) {
                        this.start();
                    } else {
                        BeneAIConfig.log("Controller", "💡 Ready to start. Check 'Auto Start On Awake' or call start() to begin.");
                    }
                }

                // Reset timer
                this.componentCheckTimer = 0;
            }
        }
    }

    /**
     * Get component references from the component manager
     */
    private findComponents(): void {
        BeneAIConfig.log("Controller", "Getting components from manager...");

        // Get components from the singleton manager
        this.cameraScript = BeneAIComponents.cameraCapture;
        this.speechScript = BeneAIComponents.speechRecognition;
        this.wsClientScript = BeneAIComponents.webSocketClient;

        // Log what we found
        BeneAIConfig.log("Controller", `  ✓ Found CameraCapture: ${this.cameraScript !== null}`);
        BeneAIConfig.log("Controller", `  ✓ Found SpeechRecognition: ${this.speechScript !== null}`);
        BeneAIConfig.log("Controller", `  ✓ Found WebSocketClient: ${this.wsClientScript !== null}`);
        BeneAIConfig.log("Controller", "  ℹ️  DebugUI not present (optional)");
    }

    /**
     * Validate all required components
     */
    private validateComponents(): boolean {
        let allConnected = true;

        if (!this.cameraScript) {
            BeneAIConfig.log("Controller", "  ⚠️  Camera Capture script not found", false);
            allConnected = false;
        } else {
            BeneAIConfig.log("Controller", "  ✓ Camera Capture connected");
        }

        if (!this.speechScript) {
            BeneAIConfig.log("Controller", "  ⚠️  Speech Recognition script not found", false);
            allConnected = false;
        } else {
            BeneAIConfig.log("Controller", "  ✓ Speech Recognition connected");
        }

        if (!this.wsClientScript) {
            BeneAIConfig.log("Controller", "  ⚠️  WebSocket Client script not found", false);
            allConnected = false;
        } else {
            BeneAIConfig.log("Controller", "  ✓ WebSocket Client connected");
        }

        if (!this.debugUIScript) {
            BeneAIConfig.log("Controller", "  ℹ️  Debug UI not found (optional)");
        } else {
            BeneAIConfig.log("Controller", "  ✓ Debug UI connected");
        }

        return allConnected;
    }

    /**
     * Set up callbacks for all components
     */
    private setupCallbacks(): void {
        BeneAIConfig.log("Controller", "Setting up component callbacks...");

        // Camera capture callback
        if (this.cameraScript) {
            this.cameraScript.onFrameEncoded = (base64: string, timestamp: number) => {
                this.onFrameReady(base64, timestamp);
            };
        }

        // Speech recognition callbacks
        if (this.speechScript) {
            this.speechScript.onFinalTranscript = (text: string) => {
                this.onFinalTranscript(text);
            };

            this.speechScript.onPartialTranscript = (text: string) => {
                this.onPartialTranscript(text);
            };
        }

        // WebSocket client callbacks
        if (this.wsClientScript) {
            this.wsClientScript.onConnectionStateChanged = (state: any) => {
                this.onConnectionStateChanged(state);
            };

            this.wsClientScript.onEmotionResult = (result: any) => {
                this.onEmotionResult(result);
            };

            this.wsClientScript.onCoachingAdvice = (advice: any) => {
                this.onCoachingAdvice(advice);
            };

            this.wsClientScript.onError = (error: string) => {
                this.onWebSocketError(error);
            };
        }

        BeneAIConfig.log("Controller", "✅ Component callbacks configured");
    }

    /**
     * Start the BeneAI session
     */
    public start(): void {
        if (this.isRunning) {
            BeneAIConfig.log("Controller", "Session already running");
            return;
        }

        BeneAIConfig.log("Controller", "=".repeat(60));
        BeneAIConfig.log("Controller", "🚀 Starting BeneAI Session...");
        BeneAIConfig.log("Controller", "=".repeat(60));

        this.isRunning = true;
        this.sessionStartTime = getTime();
        this.accumulatedTranscript = "";

        // Connect to backend
        if (this.autoConnectWebSocket && this.wsClientScript) {
            BeneAIConfig.log("Controller", "Connecting to backend...");
            this.wsClientScript.connect();
        }

        // Start camera capture
        if (this.cameraScript) {
            BeneAIConfig.log("Controller", "Starting camera capture...");
            this.cameraScript.startCapture();
        }

        // Start speech recognition
        if (this.speechScript) {
            BeneAIConfig.log("Controller", "Starting speech recognition...");
            this.speechScript.startListening();
        }

        BeneAIConfig.log("Controller", "✅ BeneAI Session started successfully");
    }

    /**
     * Stop the BeneAI session
     */
    public stop(): void {
        if (!this.isRunning) {
            return;
        }

        BeneAIConfig.log("Controller", "Stopping BeneAI session...");

        // Stop camera capture
        if (this.cameraScript) {
            this.cameraScript.stopCapture();
        }

        // Stop speech recognition
        if (this.speechScript) {
            this.speechScript.stopListening();
        }

        // Disconnect from backend
        if (this.wsClientScript) {
            this.wsClientScript.disconnect();
        }

        this.isRunning = false;

        const sessionDuration = getTime() - this.sessionStartTime;
        BeneAIConfig.log("Controller", `Session ended. Duration: ${sessionDuration.toFixed(2)}s`);
    }

    /**
     * Handle frame ready from camera capture
     */
    private onFrameReady(base64: string, timestamp: number): void {
        if (!this.isRunning) {
            return;
        }

        // Get current transcript
        const transcript = this.accumulatedTranscript;

        BeneAIConfig.log("Controller",
            `📸 Frame ready for transmission (${(base64.length * 0.75 / 1024).toFixed(2)} KB) with transcript length: ${transcript.length}`);

        // Send frame + transcript to backend
        if (this.wsClientScript && this.wsClientScript.isConnected()) {
            const sent = this.wsClientScript.sendFrame(base64, transcript, timestamp);

            if (sent) {
                BeneAIConfig.log("Controller", "✅ Frame + transcript sent to backend");

                // Update debug UI
                if (this.debugUIScript) {
                    const stats = this.wsClientScript.getStats();
                    const cameraStats = this.cameraScript?.getStats();
                    this.debugUIScript.setStats(stats.framesSent, stats.messagesReceived);
                    if (cameraStats) {
                        this.debugUIScript.setFPS(cameraStats.actualFPS);
                    }
                }
            } else {
                BeneAIConfig.log("Controller", "❌ Failed to send frame to backend", true);
            }
        } else {
            BeneAIConfig.log("Controller", "⚠️ WebSocket not connected, cannot send frame", true);
        }
    }

    /**
     * Handle final transcript from speech recognition
     */
    private onFinalTranscript(text: string): void {
        BeneAIConfig.log("Controller", `🎤 Final transcript: "${text}"`);

        // Accumulate transcript
        if (this.accumulatedTranscript.length > 0) {
            this.accumulatedTranscript += " " + text;
        } else {
            this.accumulatedTranscript = text;
        }

        // Update debug UI
        if (this.debugUIScript) {
            this.debugUIScript.setTranscript(this.accumulatedTranscript);
        }

        // Limit transcript length (keep last 500 characters)
        const maxLength = 500;
        if (this.accumulatedTranscript.length > maxLength) {
            this.accumulatedTranscript = this.accumulatedTranscript.substring(
                this.accumulatedTranscript.length - maxLength
            );
        }
    }

    /**
     * Handle partial transcript from speech recognition
     */
    private onPartialTranscript(text: string): void {
        // Update debug UI with real-time partial transcript
        if (this.debugUIScript) {
            const fullTranscript = this.accumulatedTranscript + (this.accumulatedTranscript.length > 0 ? " " : "") + text;
            this.debugUIScript.setTranscript(fullTranscript);
        }
    }

    /**
     * Handle connection state change
     */
    private onConnectionStateChanged(state: any): void {
        BeneAIConfig.log("Controller", `🌐 Connection state: ${state}`);

        // Update debug UI
        if (this.debugUIScript) {
            this.debugUIScript.setConnectionState(state);
        }

        // Handle disconnection
        if (state === "Failed" && this.isRunning) {
            BeneAIConfig.log("Controller", "❌ Connection failed - session may not work properly", true);
        }
    }

    /**
     * Handle emotion result from backend
     */
    private onEmotionResult(result: any): void {
        BeneAIConfig.log("Controller",
            `😊 Emotion: ${result.emotion} (${(result.confidence * 100).toFixed(1)}%) - State: ${result.investor_state}`);

        // Update debug UI
        if (this.debugUIScript) {
            this.debugUIScript.setEmotion(result.emotion, result.confidence, result.investor_state);
        }
    }

    /**
     * Handle coaching advice from backend
     */
    private onCoachingAdvice(advice: any): void {
        BeneAIConfig.log("Controller", `💡 Coaching: "${advice.coaching_advice}"`);

        // Update debug UI
        if (this.debugUIScript) {
            this.debugUIScript.setCoachingAdvice(advice.coaching_advice);
        }
    }

    /**
     * Handle WebSocket error
     */
    private onWebSocketError(error: string): void {
        BeneAIConfig.log("Controller", `❌ WebSocket error: ${error}`, true);

        // Update debug UI
        if (this.debugUIScript) {
            this.debugUIScript.showError(error);
        }
    }

    /**
     * Get session status
     */
    public getStatus(): {
        isRunning: boolean;
        sessionDuration: number;
        transcriptLength: number;
    } {
        const sessionDuration = this.isRunning ? getTime() - this.sessionStartTime : 0;

        return {
            isRunning: this.isRunning,
            sessionDuration: sessionDuration,
            transcriptLength: this.accumulatedTranscript.length
        };
    }
}
