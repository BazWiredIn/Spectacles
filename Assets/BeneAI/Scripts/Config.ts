/**
 * BeneAI Integration Configuration
 *
 * Configuration settings for connecting Snap Spectacles to BeneAI backend
 * for real-time emotion analysis and coaching.
 */

export class BeneAIConfig {
    // Backend WebSocket Configuration
    // IMPORTANT: Update this IP address to your backend server IP
    // For local development: Use your computer's local IP (not localhost!)
    // Example: "ws://192.168.1.100:8000/ws" or "ws://10.0.0.5:8000/ws"
    public static readonly BACKEND_WS_URL: string = "ws://192.168.4.26:8000/ws";

    // Alternative: Use cloud deployment URL
    // public static readonly BACKEND_WS_URL: string = "wss://your-app.herokuapp.com/ws";

    // Camera Configuration
    public static readonly CAMERA_FPS: number = 1; // Exactly 1 frame per second
    // Note: Camera ID (Left_Color) is set directly in BeneAICameraCapture.ts
    // Cannot initialize CameraModule at class property level - causes runtime error

    // Frame Encoding Configuration
    public static readonly JPEG_QUALITY = CompressionQuality.HighQuality;
    public static readonly ENCODING_TYPE = EncodingType.Jpg;

    // WebSocket Configuration
    public static readonly RECONNECT_DELAY_MS: number = 3000; // 3 seconds
    public static readonly MAX_RECONNECT_ATTEMPTS: number = 10;
    public static readonly PING_INTERVAL_MS: number = 25000; // 25 seconds (keep connection alive)

    // Speech Recognition Configuration
    public static readonly SPEECH_BUFFER_SIZE: number = 50; // Max words to buffer
    public static readonly SPEECH_CONFIDENCE_THRESHOLD: number = 0.5; // Minimum confidence

    // Debug Configuration
    public static readonly ENABLE_DEBUG_LOGGING: boolean = true;
    public static readonly ENABLE_DEBUG_UI: boolean = true;
    public static readonly ENABLE_CONSOLE_LOGS: boolean = true;

    // UI Configuration
    public static readonly UI_UPDATE_INTERVAL_MS: number = 100; // Update debug UI every 100ms
    public static readonly SHOW_FPS_COUNTER: boolean = true;
    public static readonly SHOW_CONNECTION_STATUS: boolean = true;
    public static readonly SHOW_LAST_EMOTION: boolean = true;

    // Message Types (must match backend)
    public static readonly MSG_TYPE_SPECTACLES_FRAME = "spectacles_frame";
    public static readonly MSG_TYPE_EMOTION_RESULT = "emotion_result";
    public static readonly MSG_TYPE_LLM_UPDATE = "llm_context_update";
    public static readonly MSG_TYPE_PING = "ping";
    public static readonly MSG_TYPE_PONG = "pong";
    public static readonly MSG_TYPE_CONNECTION = "connection";
    public static readonly MSG_TYPE_ERROR = "error";

    // Client Identification
    public static readonly CLIENT_TYPE = "spectacles";
    public static readonly CLIENT_VERSION = "1.0.0";

    /**
     * Validate configuration
     */
    public static validate(): boolean {
        if (BeneAIConfig.BACKEND_WS_URL.includes("YOUR_BACKEND_IP")) {
            print("⚠️ ERROR: Please update BACKEND_WS_URL in Config.ts with your actual backend IP!");
            return false;
        }

        if (BeneAIConfig.CAMERA_FPS <= 0 || BeneAIConfig.CAMERA_FPS > 30) {
            print("⚠️ ERROR: Invalid CAMERA_FPS value. Must be between 1-30.");
            return false;
        }

        return true;
    }

    /**
     * Get debug log prefix
     */
    public static debugPrefix(component: string): string {
        return `[BeneAI:${component}]`;
    }

    /**
     * Debug log helper
     */
    public static log(component: string, message: string, isError: boolean = false): void {
        if (!BeneAIConfig.ENABLE_CONSOLE_LOGS) return;

        const prefix = BeneAIConfig.debugPrefix(component);
        const emoji = isError ? "❌" : "✅";

        if (BeneAIConfig.ENABLE_DEBUG_LOGGING) {
            print(`${emoji} ${prefix} ${message}`);
        }
    }

    /**
     * Get frame capture interval in seconds
     */
    public static getFrameCaptureInterval(): number {
        return 1.0 / BeneAIConfig.CAMERA_FPS;
    }
}
