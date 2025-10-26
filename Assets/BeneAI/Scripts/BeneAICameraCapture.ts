import { BeneAIConfig } from "./Config";
import { BeneAIComponents } from "./BeneAIComponentManager";

/**
 * BeneAI Camera Capture
 *
 * Captures frames from Spectacles camera at exactly 1 FPS and encodes
 * them to base64 JPEG for transmission to BeneAI backend.
 */

@component
export class BeneAICameraCapture extends BaseScriptComponent {
    // Camera module and texture
    private camModule!: CameraModule;
    private camTexture: Texture | null = null;
    private camTextureProvider: any | null = null;

    // Frame capture timing
    private captureTimer: number = 0;
    private captureInterval: number = BeneAIConfig.getFrameCaptureInterval();
    private isCapturing: boolean = false;

    // Encoding state
    private isEncoding: boolean = false;
    private encodingQueue: number = 0;
    private maxEncodingQueue: number = 2; // Drop frames if more than 2 pending

    // Statistics
    private framesCaptured: number = 0;
    private framesEncoded: number = 0;
    private framesDropped: number = 0;
    private lastCaptureTime: number = 0;
    private actualFPS: number = 0;

    // Event callback
    public onFrameEncoded: ((base64: string, timestamp: number) => void) | null = null;

    onAwake() {
        BeneAIConfig.log("CameraCapture", "Initializing camera capture...");

        // Load camera module (must be done in onAwake, not at class property level)
        this.camModule = require("LensStudio:CameraModule");

        // Set up update loop for frame capture timing
        this.createEvent("UpdateEvent").bind(() => {
            this.update();
        });

        // Register with component manager
        BeneAIComponents.cameraCapture = this;

        BeneAIConfig.log("CameraCapture", "Camera capture initialized");
    }

    /**
     * Start capturing frames
     */
    public startCapture(): void {
        if (this.isCapturing) {
            BeneAIConfig.log("CameraCapture", "Already capturing frames");
            return;
        }

        BeneAIConfig.log("CameraCapture", "Starting camera capture...");

        try {
            // Create camera request for left color camera
            const camRequest = CameraModule.createCameraRequest();
            camRequest.cameraId = CameraModule.CameraId.Left_Color;

            // Request camera access
            this.camTexture = this.camModule.requestCamera(camRequest);

            if (!this.camTexture) {
                BeneAIConfig.log("CameraCapture", "Failed to request camera!", true);
                return;
            }

            // Get camera texture provider
            this.camTextureProvider = this.camTexture.control as CameraTextureProvider;

            if (!this.camTextureProvider) {
                BeneAIConfig.log("CameraCapture", "Failed to get camera texture provider!", true);
                return;
            }

            BeneAIConfig.log("CameraCapture", "✅ Camera access granted: Left_Color");
            BeneAIConfig.log("CameraCapture", `Target FPS: ${BeneAIConfig.CAMERA_FPS} (1 frame every ${this.captureInterval.toFixed(3)}s)`);

            this.isCapturing = true;
            this.captureTimer = 0;
            this.framesCaptured = 0;
            this.framesEncoded = 0;
            this.framesDropped = 0;
            this.lastCaptureTime = getTime();

        } catch (error) {
            BeneAIConfig.log("CameraCapture", `Failed to start camera: ${error}`, true);
            this.isCapturing = false;
        }
    }

    /**
     * Stop capturing frames
     */
    public stopCapture(): void {
        if (!this.isCapturing) {
            return;
        }

        BeneAIConfig.log("CameraCapture", "Stopping camera capture...");
        this.isCapturing = false;

        // Log statistics
        BeneAIConfig.log("CameraCapture",
            `Capture session ended. Captured: ${this.framesCaptured}, Encoded: ${this.framesEncoded}, Dropped: ${this.framesDropped}`);
    }

    /**
     * Update loop - handles frame capture timing
     */
    private update(): void {
        if (!this.isCapturing || !this.camTexture) {
            return;
        }

        const deltaTime = getDeltaTime();
        this.captureTimer += deltaTime;

        // Capture frame at the specified interval (1 FPS = every 1 second)
        if (this.captureTimer >= this.captureInterval) {
            this.captureFrame();
            this.captureTimer = 0;

            // Calculate actual FPS
            const currentTime = getTime();
            const timeSinceLastCapture = currentTime - this.lastCaptureTime;
            this.actualFPS = timeSinceLastCapture > 0 ? 1.0 / timeSinceLastCapture : 0;
            this.lastCaptureTime = currentTime;
        }
    }

    /**
     * Capture a single frame
     */
    private captureFrame(): void {
        if (!this.camTexture || !this.camTextureProvider) {
            BeneAIConfig.log("CameraCapture", "Cannot capture frame: camera not initialized", true);
            return;
        }

        // Check if encoding queue is full (drop frames if backend can't keep up)
        if (this.encodingQueue >= this.maxEncodingQueue) {
            this.framesDropped++;
            BeneAIConfig.log("CameraCapture",
                `⚠️ Encoding queue full, dropping frame (dropped: ${this.framesDropped})`,
                true);
            return;
        }

        try {
            this.framesCaptured++;
            const timestamp = Date.now();

            BeneAIConfig.log("CameraCapture",
                `Capturing frame #${this.framesCaptured} (Actual FPS: ${this.actualFPS.toFixed(2)})`);

            // Copy the current frame
            const frameTexture = this.camTexture.copyFrame();

            if (!frameTexture) {
                BeneAIConfig.log("CameraCapture", "Failed to copy frame!", true);
                return;
            }

            // Encode frame to base64 asynchronously
            this.encodeFrame(frameTexture, timestamp);

        } catch (error) {
            BeneAIConfig.log("CameraCapture", `Error capturing frame: ${error}`, true);
        }
    }

    /**
     * Encode frame to base64 JPEG
     */
    private encodeFrame(texture: Texture, timestamp: number): void {
        this.encodingQueue++;
        this.isEncoding = true;

        BeneAIConfig.log("CameraCapture", `Encoding frame to base64 (queue: ${this.encodingQueue})...`);

        // Encode texture to base64 asynchronously
        Base64.encodeTextureAsync(
            texture,
            (base64String: string) => {
                // Success callback
                this.onEncodeSuccess(base64String, timestamp);
            },
            () => {
                // Error callback
                this.onEncodeError();
            },
            BeneAIConfig.JPEG_QUALITY,
            BeneAIConfig.ENCODING_TYPE
        );
    }

    /**
     * Handle successful frame encoding
     */
    private onEncodeSuccess(base64String: string, timestamp: number): void {
        this.encodingQueue--;
        this.framesEncoded++;

        const sizeKB = (base64String.length * 0.75 / 1024).toFixed(2); // Approximate size in KB
        BeneAIConfig.log("CameraCapture",
            `✅ Frame encoded successfully (#${this.framesEncoded}): ${base64String.length} chars (${sizeKB} KB)`);

        // Trigger callback with encoded frame
        if (this.onFrameEncoded) {
            this.onFrameEncoded(base64String, timestamp);
        }

        // Update encoding state
        if (this.encodingQueue === 0) {
            this.isEncoding = false;
        }
    }

    /**
     * Handle frame encoding error
     */
    private onEncodeError(): void {
        this.encodingQueue--;
        this.framesDropped++;

        BeneAIConfig.log("CameraCapture", `❌ Frame encoding failed! (dropped: ${this.framesDropped})`, true);

        // Update encoding state
        if (this.encodingQueue === 0) {
            this.isEncoding = false;
        }
    }

    /**
     * Get capture statistics
     */
    public getStats(): {
        isCapturing: boolean;
        framesCaptured: number;
        framesEncoded: number;
        framesDropped: number;
        actualFPS: number;
        encodingQueue: number;
    } {
        return {
            isCapturing: this.isCapturing,
            framesCaptured: this.framesCaptured,
            framesEncoded: this.framesEncoded,
            framesDropped: this.framesDropped,
            actualFPS: this.actualFPS,
            encodingQueue: this.encodingQueue
        };
    }

    /**
     * Check if currently capturing
     */
    public isCurrentlyCapturing(): boolean {
        return this.isCapturing;
    }

    /**
     * Check if currently encoding
     */
    public isCurrentlyEncoding(): boolean {
        return this.isEncoding;
    }
}
