// Customer Interface - Calls into SmartQueue
let sdk;
let currentCall;
let isAudioMuted = false;
let isVideoMuted = false;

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
const CUSTOMER_USERNAME = 'guest@voicecc.jvega.n2.voximplant.com';
const CUSTOMER_PASSWORD = 'demo123';  // Password for guest user
const QUEUE_NUMBER = 'videoqueue';  // Can be any number since routing pattern is .* (matches all)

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
            node: VoxImplant.ConnectionNode.NODE_2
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
        // First, request camera and microphone access
        console.log('Requesting media devices...');
        const stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true
        });
        
        console.log('✓ Media access granted:', stream);
        console.log('Video tracks:', stream.getVideoTracks());
        console.log('Audio tracks:', stream.getAudioTracks());
        
        updateStatus('Connecting...', 'info');
        
        // Connect and login
        await sdk.connect(false);
        await sdk.login(CUSTOMER_USERNAME, CUSTOMER_PASSWORD);
        
    } catch (error) {
        console.error('Error:', error);
        if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
            updateStatus('Camera/microphone permission denied. Please allow access.', 'error');
        } else {
            updateStatus('Connection error: ' + error.message, 'error');
        }
        callBtn.disabled = false;
    }
}

function makeCall() {
    try {
        updateStatus('Calling support queue...', 'info');
        console.log('[CUSTOMER] Iniciando llamada a', QUEUE_NUMBER, 'con video habilitado');
        
        // Call the queue number with video enabled - WORKING FORMAT
        currentCall = sdk.call({
            number: QUEUE_NUMBER,
            video: {
                sendVideo: true,
                receiveVideo: true,
            },
        });
        
        console.log('[CUSTOMER] Llamada creada:', currentCall);
        setupCallEventListeners();
        
    } catch (error) {
        console.error('[CUSTOMER] Error al iniciar llamada:', error);
        updateStatus('Call error: ' + error.message, 'error');
        callBtn.disabled = false;
    }
}

function setupCallEventListeners() {
    currentCall.on(VoxImplant.CallEvents.Connected, () => {
        console.log('Connected to agent');
        updateStatus('Connected! Waiting for an agent...', 'info');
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
        updateStatus('Connecting to support...', 'info');
    });
    
    currentCall.on(VoxImplant.CallEvents.LocalVideoStreamAdded, (e) => {
        console.log('Local video stream added:', e);
        console.log('Stream object:', e.stream);
        console.log('Stream tracks:', e.stream ? e.stream.getTracks() : 'no stream');
        
        if (e.stream) {
            localVideo.srcObject = e.stream;
            localVideo.play().then(() => {
                console.log('✓ Local video playing');
            }).catch(err => {
                console.error('✗ Error playing local video:', err);
            });
        } else {
            console.error('✗ No stream in LocalVideoStreamAdded event');
        }
    });
    
    currentCall.on(VoxImplant.CallEvents.EndpointAdded, (e) => {
        console.log('Agent endpoint added!');
        console.log('Endpoint object:', e.endpoint);
        updateStatus('Agent connected!', 'success');
        callControls.style.display = 'flex';
        
        e.endpoint.on(VoxImplant.EndpointEvents.RemoteMediaAdded, (evt) => {
            console.log('Remote media added:', evt);
            console.log('MediaRenderer:', evt.mediaRenderer);
            console.log('MediaRenderer kind:', evt.mediaRenderer ? evt.mediaRenderer.kind : 'undefined');
            console.log('MediaRenderer stream:', evt.mediaRenderer ? evt.mediaRenderer.stream : 'undefined');
            
            if (evt.mediaRenderer && evt.mediaRenderer.kind === 'video') {
                console.log('Setting remote video stream');
                remoteVideo.srcObject = evt.mediaRenderer.stream;
                remoteVideo.play().then(() => {
                    console.log('✓ Remote video playing');
                }).catch(err => {
                    console.error('✗ Error playing remote video:', err);
                });
            } else {
                console.log('Media renderer is not video or undefined');
            }
        });
        
        e.endpoint.on(VoxImplant.EndpointEvents.RemoteMediaRemoved, (evt) => {
            console.log('Remote media removed:', evt);
        });
    });
}

function handleHangup() {
    if (currentCall) {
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
}

function handleVideo() {
    if (!currentCall) return;
    isVideoMuted = !isVideoMuted;
    currentCall.sendVideo(!isVideoMuted);
    videoBtn.textContent = isVideoMuted ? 'Video On' : 'Video Off';
}

function updateStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = 'status ' + type;
    console.log('[Status]', message);
}

function resetUI() {
    callBtn.disabled = false;
    callControls.style.display = 'none';
    localVideo.srcObject = null;
    remoteVideo.srcObject = null;
    
    if (sdk) {
        sdk.disconnect();
    }
}
