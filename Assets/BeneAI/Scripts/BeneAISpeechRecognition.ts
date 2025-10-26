import { BeneAIConfig } from "./Config";
import { BeneAIComponents } from "./BeneAIComponentManager";

/**
 * BeneAI Speech Recognition
 *
 * On-device speech recognition using Spectacles ASR (Automatic Speech Recognition).
 * Captures continuous transcription and buffers text for sending to backend.
 */

@component
export class BeneAISpeechRecognition extends BaseScriptComponent {
    // ASR Module
    private asr!: AsrModule;
    private options: AsrModule.AsrTranscriptionOptions | null = null;

    // Recognition state
    private isListening: boolean = false;

    // Transcript buffer
    private currentTranscript: string = "";
    private partialTranscript: string = "";
    private wordBuffer: string[] = [];
    private lastFinalTime: number = 0;

    // Statistics
    private wordsRecognized: number = 0;
    private partialUpdates: number = 0;
    private finalTranscriptions: number = 0;

    // Event callbacks
    public onPartialTranscript: ((text: string) => void) | null = null;
    public onFinalTranscript: ((text: string) => void) | null = null;
    public onTranscriptUpdate: ((fullText: string) => void) | null = null;

    onAwake() {
        BeneAIConfig.log("SpeechRecognition", "Initializing speech recognition...");

        // Load ASR module (must be done in onAwake, not at class property level)
        this.asr = require("LensStudio:AsrModule");

        try {
            // Create ASR transcription options
            this.options = AsrModule.AsrTranscriptionOptions.create();

            // Configure ASR settings
            this.options.silenceUntilTerminationMs = 500; // 500ms of silence before finalizing
            this.options.mode = AsrModule.AsrMode.Balanced; // Balanced mode (speed vs accuracy)

            // Set up transcription update event
            this.options.onTranscriptionUpdateEvent.add((args) => {
                this.onTranscriptionUpdate(args);
            });

            // Set up error event
            this.options.onTranscriptionErrorEvent.add((args) => {
                this.onTranscriptionError(args);
            });

            // Register with component manager
            BeneAIComponents.speechRecognition = this;

            BeneAIConfig.log("SpeechRecognition", "✅ Speech recognition initialized");

        } catch (error) {
            BeneAIConfig.log("SpeechRecognition", `Failed to initialize: ${error}`, true);
        }
    }

    /**
     * Start listening for speech
     */
    public startListening(): void {
        if (this.isListening) {
            BeneAIConfig.log("SpeechRecognition", "Already listening");
            return;
        }

        if (!this.options) {
            BeneAIConfig.log("SpeechRecognition", "ASR options not initialized!", true);
            return;
        }

        try {
            BeneAIConfig.log("SpeechRecognition", "Starting speech recognition...");
            this.asr.startTranscribing(this.options);
            this.isListening = true;

            // Reset state
            this.currentTranscript = "";
            this.partialTranscript = "";
            this.wordBuffer = [];
            this.wordsRecognized = 0;
            this.partialUpdates = 0;
            this.finalTranscriptions = 0;

            BeneAIConfig.log("SpeechRecognition", "✅ Speech recognition started - listening...");

        } catch (error) {
            BeneAIConfig.log("SpeechRecognition", `Failed to start: ${error}`, true);
            this.isListening = false;
        }
    }

    /**
     * Stop listening for speech
     */
    public stopListening(): void {
        if (!this.isListening) {
            return;
        }

        try {
            BeneAIConfig.log("SpeechRecognition", "Stopping speech recognition...");
            this.asr.stopTranscribing();
            this.isListening = false;

            BeneAIConfig.log("SpeechRecognition",
                `Session ended. Final: ${this.finalTranscriptions}, Partial: ${this.partialUpdates}, Words: ${this.wordsRecognized}`);

        } catch (error) {
            BeneAIConfig.log("SpeechRecognition", `Failed to stop: ${error}`, true);
        }
    }

    /**
     * Handle transcription update from ASR
     */
    private onTranscriptionUpdate(args: any): void {
        try {
            const text = args.text || "";
            const isFinal = args.isFinal || false;

            if (isFinal) {
                // Final transcription
                this.finalTranscriptions++;
                this.lastFinalTime = getTime();

                BeneAIConfig.log("SpeechRecognition", `Final transcription: "${text}"`);

                // Add to current transcript
                if (text.trim().length > 0) {
                    // Count words
                    const words = text.trim().split(/\s+/);
                    this.wordsRecognized += words.length;

                    // Add to word buffer
                    this.wordBuffer.push(...words);

                    // Trim buffer if too large
                    if (this.wordBuffer.length > BeneAIConfig.SPEECH_BUFFER_SIZE) {
                        this.wordBuffer = this.wordBuffer.slice(-BeneAIConfig.SPEECH_BUFFER_SIZE);
                    }

                    // Update current transcript
                    if (this.currentTranscript.length > 0) {
                        this.currentTranscript += " " + text;
                    } else {
                        this.currentTranscript = text;
                    }

                    // Trigger callback
                    if (this.onFinalTranscript) {
                        this.onFinalTranscript(text);
                    }

                    if (this.onTranscriptUpdate) {
                        this.onTranscriptUpdate(this.currentTranscript);
                    }
                }

                // Clear partial transcript
                this.partialTranscript = "";

            } else {
                // Partial transcription
                this.partialUpdates++;
                this.partialTranscript = text;

                BeneAIConfig.log("SpeechRecognition", `Partial: "${text}"`);

                // Trigger callback
                if (this.onPartialTranscript) {
                    this.onPartialTranscript(text);
                }
            }

        } catch (error) {
            BeneAIConfig.log("SpeechRecognition", `Error in transcription update: ${error}`, true);
        }
    }

    /**
     * Handle transcription error
     */
    private onTranscriptionError(args: any): void {
        BeneAIConfig.log("SpeechRecognition", `Transcription error: ${JSON.stringify(args)}`, true);
    }

    /**
     * Get current full transcript
     */
    public getCurrentTranscript(): string {
        return this.currentTranscript;
    }

    /**
     * Get recent transcript (last N words)
     */
    public getRecentTranscript(wordCount: number = 10): string {
        const recentWords = this.wordBuffer.slice(-wordCount);
        return recentWords.join(" ");
    }

    /**
     * Get transcript since last frame
     * Returns new text since the last call to this method
     */
    public getTranscriptSinceLastFrame(): string {
        const transcript = this.currentTranscript;
        this.currentTranscript = ""; // Clear for next frame
        return transcript;
    }

    /**
     * Get word buffer
     */
    public getWordBuffer(): string[] {
        return [...this.wordBuffer];
    }

    /**
     * Clear transcript buffer
     */
    public clearTranscript(): void {
        BeneAIConfig.log("SpeechRecognition", "Clearing transcript buffer");
        this.currentTranscript = "";
        this.partialTranscript = "";
        this.wordBuffer = [];
    }

    /**
     * Get recognition statistics
     */
    public getStats(): {
        isListening: boolean;
        wordsRecognized: number;
        partialUpdates: number;
        finalTranscriptions: number;
        bufferSize: number;
        currentTranscriptLength: number;
    } {
        return {
            isListening: this.isListening,
            wordsRecognized: this.wordsRecognized,
            partialUpdates: this.partialUpdates,
            finalTranscriptions: this.finalTranscriptions,
            bufferSize: this.wordBuffer.length,
            currentTranscriptLength: this.currentTranscript.length
        };
    }

    /**
     * Check if currently listening
     */
    public isCurrentlyListening(): boolean {
        return this.isListening;
    }

    /**
     * Get partial transcript (real-time)
     */
    public getPartialTranscript(): string {
        return this.partialTranscript;
    }
}
