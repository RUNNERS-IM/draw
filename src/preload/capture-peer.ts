import { ipcRenderer } from 'electron'

const channels = new Map<string, RTCDataChannel>()
const peers = new Map<string, RTCPeerConnection>()
function close(id: string) {
  ipcRenderer.send('capture-closed', id)
  channels.delete(id)
  peers.get(id)?.close()
  peers.delete(id)
}
function attach(id: string, channel: RTCDataChannel) {
  channels.set(id, channel)
  channel.onopen = () => ipcRenderer.send('capture-open', id)
  channel.onmessage = (e) => {
    if (typeof e.data === 'string' && e.data.length < 200000) {
      ipcRenderer.send('capture-data', id, e.data)
    }
  }
  channel.onclose = () => {
    if (channels.get(id) === channel) {
      close(id)
    }
  }
}
ipcRenderer.on('capture-send', (_, id, data) => {
  const channel = channels.get(id)
  if (channel?.readyState === 'open') {
    channel.send(data)
  }
})
ipcRenderer.on('capture-signal', async (_, id, phase, description) => {
  try {
    if (phase === 'close') {
      close(id)
      return
    }
    if (phase === 'answer') {
      await peers.get(id)?.setRemoteDescription(description)
      return
    }
    close(id)
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })
    peers.set(id, pc)
    if (phase === 'offer') {
      pc.ondatachannel = (e) => attach(id, e.channel)
      await pc.setRemoteDescription(description)
    } else {
      attach(id, pc.createDataChannel('capture'))
    }
    // 후보를 모두 모아 한 번에 보내면 뒤늦게 도착한 후보가 다른 연결에 섞이지 않는다.
    const gathered = new Promise<void>((resolve) => {
      pc.onicecandidate = (e) => {
        if (!e.candidate) {
          resolve()
        }
      }
      setTimeout(resolve, 5000)
    })
    await pc.setLocalDescription(
      phase === 'offer' ? await pc.createAnswer() : await pc.createOffer()
    )
    await gathered
    if (peers.get(id) === pc) {
      ipcRenderer.send('capture-description', id, pc.localDescription?.toJSON())
    }
  } catch {
    close(id)
  }
})
