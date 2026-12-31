import { actions } from './action-sheet'
import { prepare } from './compose'
const source = location.search.includes('b56') ? actions() : prepare()
self.onmessage = async ({
  data: { look, port },
}: MessageEvent<{ look: string; port: MessagePort }>) => {
  try {
    const bitmap = (await (await source)(look)).transferToImageBitmap()
    port.postMessage({ bitmap }, [bitmap])
  } catch (error) {
    port.postMessage({ error: String(error) })
  } finally {
    port.close()
  }
}
