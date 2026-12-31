import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import CssWorker from 'monaco-editor/language/css/css.worker?worker'
import HtmlWorker from 'monaco-editor/language/html/html.worker?worker'
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker'

// Use the bundled monaco-editor package instead of loading it from the CDN
self.MonacoEnvironment = {
  getWorker(_, label) {
    if (label === 'css') return new CssWorker()
    if (label === 'html') return new HtmlWorker()
    if (label === 'javascript' || label === 'typescript') return new TsWorker()
    return new EditorWorker()
  }
}

loader.config({ monaco })
