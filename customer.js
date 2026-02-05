// Customer Interface - Calls into SmartQueue
let sdk;
let currentCall;
let isAudioMuted = false;
let isVideoMuted = false;
let localStream = null;  // Store local stream globally

// DOM elements
const callBtn = document.getElementById('callBtn');
const hangupBtn = document.getElementById('hangupBtn');
const muteBtn = document.getElementById('muteBtn');
const videoBtn = document.getElementById('videoBtn');
const statusDiv = document.getElementById('status');
const callControls = document.getElementById('callControls');
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');

// Customer credentials - using guest user
const CUSTOMER_USERNAME = 'guest@voicecc.jvega.voximplant.com';
const CUSTOMER_PASSWORD = 'demo123';
const QUEUE_NUMBER = 'videoqueue';

window.addEventListener('DOMContentLoaded', () => {
    console.log('Customer interface loaded');
    initSDK();
    setupEventListeners();
});

async function initSDK() {
    try {
        sdk = VoxImplant.getInstance();
        
        sdk.on(VoxImplant.Events.SDKReady, onSDKReady);
        sdk.on(VoxImplant.Events.ConnectionEstablished, () => {
            console.log('Connected to Voximplant');
        });
        sdk.on(VoxImplant.Events.ConnectionFailed, (e) => {
            console.error('Connection failed:', e);
            updateStatus('Connection failed', 'error');
        });
        sdk.on(VoxImplant.Events.AuthResult, onAuthResult);
        
        await sdk.init({
            micRequired: true,
            videoSupport: true,
            node: VoxImplant.ConnectionNode.NODE_2,
            progressTone: true,
            showDebugInfo: true
        });
        
        console.log('SDK initialized for customer');
        
    } catch (error) {
        console.error('SDK init error:', error);
        updateStatus('Failed to initialize: ' + error.message, 'error');
    }
}

function setupEventListeners() {
    callBtn.addEventListener('click', handleCall);
    hangupBtn.addEventListener('click', handleHangup);
    muteBtn.addEventListener('click', handleMute);
    videoBtn.addEventListener('click', handleVideo);
}

function onSDKReady() {
    console.log('SDK Ready');
    updateStatus('Click "Start Video Call" to connect with an agent', 'success');
    callBtn.disabled = false;
}

function onAuthResult(e) {
    if (e.result) {
        console.log('Customer logged in');
        // After login, make the call automatically
        makeCall();
    } else {
        console.error('Login failed:', e.code);
        updateStatus('Login failed. Please check credentials.', 'error');
        callBtn.disabled = false;
    }
}

async function handleCall() {
    callBtn.disabled = true;
    updateStatus('Requesting camera and microphone access...', 'info');
    
    try {
        // CRITICAL: Request media access FIRST and show local video
        console.log('[CUSTOMER] Requesting media devices...');
        localStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true
        });
        
        console.log('[CUSTOMER] ✓ Media access granted:', localStream);
        console.log('[CUSTOMER] Video tracks:', localStream.getVideoTracks());
        console.log('[CUSTOMER] Audio tracks:', localStream.getAudioTracks());
        
        // SHOW LOCAL VIDEO IMMEDIATELY
        localVideo.srcObject = localStream;
        localVideo.play().catch(err => {
            console.error('Error playing local video:', err);
            // Local video is muted, so this should work
        });
        
        console.log('[CUSTOMER] ✓ Local video displayed');
        
        // Now connect and login
        updateStatus('Connecting...', 'info');
        await sdk.connect(false);
        await sdk.login(CUSTOMER_USERNAME, CUSTOMER_PASSWORD);
        
    } catch (error) {
        console.error('[CUSTOMER] Error accessing media or connecting:', error);
        updateStatus('Error: ' + error.message, 'error');
        callBtn.disabled = false;
        
        // Clean up stream if it was created
        if (localStream) {
            localStream.getTracks().forEach(track => track.stop());
            localStream = null;
        }
    }
}

function makeCall() {
    if (!localStream) {
        console.error('[CUSTOMER] No local stream available!');
        updateStatus('Error: No camera/microphone access', 'error');
        callBtn.disabled = false;
        return;
    }
    
    try {
        updateStatus('Calling support queue...', 'info');
        
        console.log('[CUSTOMER] Starting call to', QUEUE_NUMBER, 'with video enabled');
        
        // Call the queue WITH the local stream
        currentCall = sdk.call({
            number: QUEUE_NUMBER,
            video: {
                sendVideo: true,
                receiveVideo: true
            }
        }, localStream);  // CRITICAL: Pass localStream here!
        
        console.log('[CUSTOMER] Call created:', currentCall);
        setupCallEventListeners();
        
    } catch (error) {
        console.error('[CUSTOMER] Call error:', error);
        updateStatus('Call error: ' + error.message, 'error');
        callBtn.disabled = false;
    }
}

function setupCallEventListeners() {
    if (!currentCall) {
        console.error('No call to setup listeners');
        return;
    }
    
    console.log('Setting up call event listeners...');
    
    currentCall.on(VoxImplant.CallEvents.Connected, () => {
        console.log('✓ Call connected - in queue');
        updateStatus('Connected! Waiting for an agent...', 'info');
        hangupBtn.disabled = false;
        muteBtn.disabled = false;
        videoBtn.disabled = false;
    });
    
    currentCall.on(VoxImplant.CallEvents.Disconnected, () => {
        console.log('Call disconnected');
        updateStatus('Call ended', 'warning');
        resetUI();
    });
    
    currentCall.on(VoxImplant.CallEvents.Failed, (e) => {
        console.error('Call failed:', e);
        updateStatus('Call failed: ' + (e.reason || 'Unknown error'), 'error');
        resetUI();
    });
    
    currentCall.on(VoxImplant.CallEvents.ProgressToneStart, () => {
        console.log('Progress tone started (ringing)');
        updateStatus('Connecting to support...', 'info');
    });
    
    currentCall.on(VoxImplant.CallEvents.ProgressToneStop, () => {
        console.log('Progress tone stopped');
    });
    
    // REMOTE ENDPOINT - Agent joined!
    currentCall.on(VoxImplant.CallEvents.EndpointAdded, (e) => {
        console.log('✓ Agent endpoint added!');
        updateStatus('Agent connected!', 'success');
        callControls.style.display = 'flex';
        
        // Listen for agent's media streams
        e.endpoint.on(VoxImplant.EndpointEvents.RemoteMediaAdded, (evt) => {
            console.log('Remote media added:', evt);
            console.log('MediaRenderer:', evt.mediaRenderer);
            
            if (evt.mediaRenderer) {
                const kind = evt.mediaRenderer.kind;
                console.log('MediaRenderer kind:', kind);
                console.log('MediaRenderer stream:', evt.mediaRenderer.stream);
                
                if (kind === 'video') {
                    console.log('Setting remote video stream');
                    remoteVideo.srcObject = evt.mediaRenderer.stream;
                    remoteVideo.play().catch(err => {
                        console.error('Error playing remote video:', err);
                    }).then(() => {
                        console.log('✓ Remote video playing');
                    });
                } else if (kind === 'audio') {
                    console.log('✓ Remote audio received');
                }
            } else {
                console.log('Media renderer is not video or undefined');
            }
        });
        
        e.endpoint.on(VoxImplant.EndpointEvents.RemoteMediaRemoved, (evt) => {
            console.log('Remote media removed:', evt);
            if (evt.mediaRenderer && evt.mediaRenderer.kind === 'video') {
                remoteVideo.srcObject = null;
            }
        });
    });
}

function handleHangup() {
    if (currentCall) {
        console.log('Hanging up...');
        currentCall.hangup();
        currentCall = null;
        resetUI();
    }
}

function handleMute() {
    if (!currentCall) return;
    isAudioMuted = !isAudioMuted;
    currentCall.muteMicrophone(isAudioMuted);
    muteBtn.textContent = isAudioMuted ? 'Unmute' : 'Mute';
    console.log('Microphone', isAudioMuted ? 'muted' : 'unmuted');
}

function handleVideo() {
    if (!currentCall) return;
    isVideoMuted = !isVideoMuted;
    currentCall.sendVideo(!isVideoMuted);
    videoBtn.textContent = isVideoMuted ? 'Video On' : 'Video Off';
    console.log('Video', isVideoMuted ? 'disabled' : 'enabled');
}

function updateStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = 'status ' + type;
    console.log('[Status]', message);
}

function resetUI() {
    callBtn.disabled = false;
    callControls.style.display = 'none';
    hangupBtn.disabled = true;
    muteBtn.disabled = true;
    videoBtn.disabled = true;
    muteBtn.textContent = 'Mute';
    videoBtn.textContent = 'Video Off';
    isAudioMuted = false;
    isVideoMuted = false;
    
    // Stop and clear local video stream
    if (localStream) {
        console.log('Stopping local stream tracks');
        localStream.getTracks().forEach(track => {
            console.log('Stopping track:', track.kind);
            track.stop();
        });
        localStream = null;
    }
    
    // Clear video elements
    localVideo.srcObject = null;
    
    // Clear remote video
    if (remoteVideo.srcObject) {
        const tracks = remoteVideo.srcObject.getTracks();
        tracks.forEach(track => track.stop());
        remoteVideo.srcObject = null;
    }
    
    if (sdk) {
        sdk.disconnect();
    }
    
    updateStatus('Click "Start Video Call" to connect with an agent', 'success');
}
