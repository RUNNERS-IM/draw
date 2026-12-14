import type { Callback, ColorOption, Figure, FigureInfo } from '../types'
import './DrawDesk.scss'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { palmMinContactArea, palmMinContactLength } from '../constants'
import { getMouseCoordinates } from '../utils/general'
import {
  drawPen,
  drawRainbowPen,
  drawHighlighter,
  drawRainbowHighlighter,
  drawLine,
  drawLineActive,
  drawArrow,
  drawArrowActive,
  drawFlatArrow,
  drawFlatArrowActive,
  drawRectangle,
  drawRectangleActive,
  drawDiamond,
  drawDiamondActive,
  drawOval,
  drawOvalActive,
  drawLaser,
  drawEraserTail,
  drawText,
  drawNumberBadge
} from './drawer/figures'

function getCanvasViewport() {
  return { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1 }
}

const DrawDesk = ({
  allFigures,
  allFadeFigures,
  allLaserFigures,
  allEraserFigures,
  fadeOpacity,
  activeFigureInfo,
  cursorType,
  handleMouseDown,
  handleMouseMove,
  handleMouseUp,
  handleDoubleClick,
  updateRainbowColorDeg,
  activeTool,
  handleChangeTool,
  colorList
}: {
  allFigures: Figure[]
  allFadeFigures: Figure[]
  allLaserFigures: Figure[]
  allEraserFigures: Figure[]
  fadeOpacity: number
  activeFigureInfo: FigureInfo
  cursorType: string
  handleMouseDown: Callback
  handleMouseMove: Callback
  handleMouseUp: Callback
  handleDoubleClick: Callback
  updateRainbowColorDeg: Callback
  activeTool: string
  handleChangeTool: Callback
  colorList: ColorOption[]
}) => {
  const canvasRef = useRef<any>(null)
  const offscreenCanvasRef = useRef<any>(null)

  const prevToolRef = useRef<any>(null)
  const simulateKeyDown = useRef(false)

  const [viewport, setViewport] = useState(getCanvasViewport)
  const { width, height, dpr } = viewport

  useEffect(() => {
    const resolution = window.matchMedia(`(resolution: ${dpr}dppx)`)
    const refresh = () => {
      const next = getCanvasViewport()
      setViewport((previous) =>
        previous.width === next.width &&
        previous.height === next.height &&
        previous.dpr === next.dpr
          ? previous
          : next
      )
    }
    window.addEventListener('resize', refresh)
    resolution.addEventListener('change', refresh)
    refresh()
    return () => {
      window.removeEventListener('resize', refresh)
      resolution.removeEventListener('change', refresh)
    }
  }, [dpr])

  useLayoutEffect(() => {
    // Main canvas layer setup
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    canvas.width = Math.floor(width * dpr)
    canvas.height = Math.floor(height * dpr)

    ctx.scale(dpr, dpr)

    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`

    // Offscreen canvas layer setup
    if (!offscreenCanvasRef.current) {
      offscreenCanvasRef.current = document.createElement('canvas')
    }

    const offscreenCanvas = offscreenCanvasRef.current
    const offCtx = offscreenCanvas.getContext('2d')

    offscreenCanvas.width = canvas.width
    offscreenCanvas.height = canvas.height

    offCtx.scale(dpr, dpr)
  }, [width, height, dpr])

  useEffect(() => {
    draw(
      allFigures,
      allFadeFigures,
      allLaserFigures,
      allEraserFigures,
      activeFigureInfo,
      fadeOpacity,
      offscreenCanvasRef.current
    )
  }, [
    allFigures,
    allFadeFigures,
    allLaserFigures,
    allEraserFigures,
    activeFigureInfo,
    fadeOpacity,
    colorList,
    viewport
  ])

  const draw = (
    allFigures: Figure[],
    allFadeFigures: Figure[],
    allLaserFigures: Figure[],
    allEraserFigures: Figure[],
    activeFigureInfo: FigureInfo,
    fadeOpacity: number,
    offscreenCanvas: HTMLCanvasElement
  ) => {
    const ctx = canvasRef.current.getContext('2d')
    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)

    allFigures.forEach((figure: Figure) => {
      if (['brush', 'pen'].includes(figure.type)) {
        if (colorList[figure.colorIndex].isRainbow) {
          drawRainbowPen(ctx, offscreenCanvas, figure, updateRainbowColorDeg)
        } else {
          drawPen(ctx, figure, colorList)
        }
      }

      if (figure.type === 'highlighter') {
        if (colorList[figure.colorIndex].isRainbow) {
          drawRainbowHighlighter(ctx, offscreenCanvas, figure, updateRainbowColorDeg)
        } else {
          drawHighlighter(ctx, figure, colorList)
        }
      }

      if (figure.type === 'arrow') {
        drawArrow(ctx, figure, updateRainbowColorDeg, colorList)

        if (activeFigureInfo && figure.id === activeFigureInfo.id) {
          drawArrowActive(ctx, figure, activeFigureInfo.hoveredDotName)
        }
      }

      if (figure.type === 'flat_arrow') {
        drawFlatArrow(ctx, figure, updateRainbowColorDeg, colorList)

        if (activeFigureInfo && figure.id === activeFigureInfo.id) {
          drawFlatArrowActive(ctx, figure, activeFigureInfo.hoveredDotName)
        }
      }

      if (figure.type === 'line') {
        drawLine(ctx, figure, updateRainbowColorDeg, colorList)

        if (activeFigureInfo && figure.id === activeFigureInfo.id) {
          drawLineActive(ctx, figure, activeFigureInfo.hoveredDotName)
        }
      }

      if (figure.type === 'rectangle') {
        drawRectangle(ctx, figure, updateRainbowColorDeg, colorList)

        if (activeFigureInfo && figure.id === activeFigureInfo.id) {
          drawRectangleActive(ctx, figure, activeFigureInfo.hoveredDotName)
        }
      }

      if (figure.type === 'diamond') {
        drawDiamond(ctx, figure, updateRainbowColorDeg, colorList)

        if (activeFigureInfo && figure.id === activeFigureInfo.id) {
          drawDiamondActive(ctx, figure, activeFigureInfo.hoveredDotName)
        }
      }

      if (figure.type === 'oval') {
        drawOval(ctx, figure, updateRainbowColorDeg, colorList)

        if (activeFigureInfo && figure.id === activeFigureInfo.id) {
          drawOvalActive(ctx, figure, activeFigureInfo.hoveredDotName)
        }
      }

      if (figure.type === 'number') {
        drawNumberBadge(
          ctx,
          figure,
          colorList[figure.colorIndex],
          activeFigureInfo?.id === figure.id
        )
      }

      if (figure.type === 'text') {
        let isActive = false
        let dotName = null

        if (activeFigureInfo && figure.id === activeFigureInfo.id) {
          isActive = true
          dotName = activeFigureInfo.hoveredDotName
        }

        drawText(ctx, figure, updateRainbowColorDeg, isActive, dotName, colorList)
      }
    })

    allFadeFigures.forEach((figure: Figure) => {
      if (figure.type === 'fadepen') {
        if (colorList[figure.colorIndex].isRainbow) {
          drawRainbowPen(ctx, offscreenCanvas, figure, updateRainbowColorDeg, fadeOpacity)
        } else {
          drawPen(ctx, figure, colorList, { fadeOpacity })
        }
      }
    })

    allLaserFigures.forEach((figure: Figure) => {
      drawLaser(ctx, figure)
    })

    allEraserFigures.forEach((figure: Figure) => {
      drawEraserTail(ctx, figure)
    })
  }

  const isTemporaryEraser = (event: any) => {
    const contactLength = Math.max(event.width, event.height)
    const contactArea = event.width * event.height
    const isPalm = contactLength >= palmMinContactLength && contactArea >= palmMinContactArea

    return (
      (event.pointerType === 'pen' && event.button === 5) ||
      (event.pointerType === 'mouse' && event.button === 1) ||
      (event.pointerType === 'touch' && isPalm)
    )
  }

  const onPointerDown = (event: any) => {
    event.preventDefault() // NOTE: Required for Text figure

    if (event.pointerType === 'mouse' && event.button === 2) {
      return
    }

    if (isTemporaryEraser(event) && activeTool !== 'eraser') {
      // Hard Trick! Rethink!
      prevToolRef.current = activeTool
      simulateKeyDown.current = true

      handleChangeTool('eraser')
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)

    const coordinates = getMouseCoordinates(event)
    handleMouseDown(coordinates)
  }

  const onPointerMove = (event: any) => {
    if (simulateKeyDown.current && activeTool === 'eraser') {
      simulateKeyDown.current = false

      event.currentTarget.setPointerCapture(event.pointerId)

      const coordinates = getMouseCoordinates(event)
      handleMouseDown(coordinates)

      return
    }

    const coordinates = getMouseCoordinates(event)

    handleMouseMove(coordinates)
  }

  const onPointerUp = (event: any) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }

    const coordinates = getMouseCoordinates(event)
    handleMouseUp(coordinates)

    if (prevToolRef.current) {
      handleChangeTool(prevToolRef.current)

      prevToolRef.current = null
      simulateKeyDown.current = false
    }
  }

  const onDoubleClick = (event: any) => {
    const coordinates = getMouseCoordinates(event)

    handleDoubleClick(coordinates)
  }

  return (
    <canvas
      id="canvas"
      ref={canvasRef}
      style={{ cursor: cursorType }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
    />
  )
}

export default DrawDesk
