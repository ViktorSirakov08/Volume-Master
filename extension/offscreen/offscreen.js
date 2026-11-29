import { createAudioGraph } from './audio-graph.js';
import { cleanAudio } from '../lib/settings.js';

const sessions = new Map();

async function start({ tabId, streamId, audio, limiter, title }) {
  stop(tabId);
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } }
  });
  const context = new AudioContext();
  const graph = createAudioGraph(context, context.createMediaStreamSource(stream));
  const session = { stream, context, graph, audio: cleanAudio(audio), title };
  graph.apply(session.audio, limiter);
  await context.resume();
  sessions.set(tabId, session);

  stream.getAudioTracks()[0].addEventListener('ended', () => {
    if (sessions.get(tabId) !== session) return;
    stop(tabId);
    chrome.runtime.sendMessage({ target: 'background', type: 'ended', tabId });
  });
}

function stop(tabId) {
  const session = sessions.get(tabId);
  if (!session) return;
  sessions.delete(tabId);
  session.stream.getTracks().forEach((track) => track.stop());
  session.context.close();
}

function update(tabId, audio, limiter) {
  const session = sessions.get(tabId);
  if (!session) return false;
  session.audio = cleanAudio(audio);
  session.graph.apply(session.audio, limiter);
  return true;
}

function list() {
  const result = [];
  for (const [tabId, session] of sessions) {
    result.push({ tabId, audio: session.audio, title: session.title });
  }
  return result;
}

async function handle(message) {
  switch (message.type) {
    case 'start':
      await start(message);
      return {};
    case 'update':
      return { found: update(message.tabId, message.audio, message.limiter) };
    case 'stop':
      stop(message.tabId);
      return {};
    case 'list':
      return { sessions: list() };
    default:
      throw new Error('Unknown message: ' + message.type);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message.target !== 'offscreen') return false;
  handle(message)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => sendResponse({ ok: false, error: error.message }));
  return true;
});
