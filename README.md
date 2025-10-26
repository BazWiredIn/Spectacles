# BeneAI Spectacles Integration

Real-time emotion detection and AI coaching for Snap Spectacles, powered by BeneAI backend.

## Features

- **Camera Capture**: 1 FPS frame capture from Spectacles camera
- **Speech Recognition**: On-device ASR for real-time transcription
- **Emotion Detection**: Hume AI-powered facial emotion analysis
- **WebSocket Streaming**: Real-time data transmission to backend
- **AI Coaching**: Context-aware negotiation coaching (backend integration)

## Status

✅ **Working:**
- Camera capture @ 1 FPS
- Speech transcription
- WebSocket streaming
- Emotion detection (10+ emotions detected with up to 87% confidence)
- Spectacles → Backend integration complete

## Architecture

```
Spectacles (Client)
├── BeneAICameraCapture.ts - Camera frame capture
├── BeneAISpeechRecognition.ts - On-device ASR
├── BeneAIWebSocketClient.ts - Backend communication
├── BeneAIController.ts - Main coordinator
├── BeneAIComponentManager.ts - Singleton pattern
├── BeneAIDebugUI.ts - Debug overlay
└── Config.ts - Configuration
```

## Setup

1. Open in Lens Studio v5.12.1
2. Update `Config.ts` with your backend WebSocket URL
3. Build and deploy to Spectacles
4. Ensure backend is running at the configured URL

## Requirements

- Lens Studio 5.12.1+
- Snap Spectacles
- BeneAI Backend (separate repository)

## Backend Configuration

Update `Config.ts`:
```typescript
public static readonly BACKEND_WS_URL: string = "ws://YOUR_IP:8000/ws";
```

## License

Proprietary - BeneAI Project
