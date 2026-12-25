import type { PropertyType } from '@shared/enums'
import { cx } from '../../lib/cx'

// Decorative category drawings, independent of the photos supplied with a notice.
// All elevations share a baseline at y=100, so they also form the setup streetscape.
const PAPER = 'var(--edk-paper)'
const WASH = 'var(--edk-wash)'
const INK = 'var(--edk-ink)'

function Tree({ x, scale = 1 }: { x: number; scale?: number }) {
  return (
    <g transform={`translate(${x} 100) scale(${scale})`}>
      <path d="M0-10C-23-9-13-45 0-46 13-45 23-9 0-10Z" fill={WASH} />
      <path d="M0 0v-32m0 15-6-6m6 2 6-7" />
    </g>
  )
}

function Windows({ y, xs }: { y: number; xs: number[] }) {
  return xs.map((x) => (
    <g key={x} transform={`translate(${x} ${y})`} strokeWidth="1">
      <path d="M-5-2H5M-4 0h8v13h-8ZM-5 14H5" fill={WASH} />
      <path d="M0 0v13M-4 4h8" />
    </g>
  ))
}

function Townhouse() {
  const bays = [33, 49, 65, 81, 97]
  return (
    <g fill={PAPER}>
      <path d="M34 28V12h7v16m43 0V15h7v13" />
      <path d="M20 33l12-15h66l12 15Z" fill={WASH} />
      <path d="M24 33h82v67H24z" />
      <path d="M21 33h88v4H21zM23 58h84M23 80h84v3H23z" fill={WASH} />
      <path d="M51 33l14-10 14 10Zm9-3h10M54 37v42m22-42v42" />
      <circle cx="65" cy="29" r="1.5" />
      <Windows xs={bays} y={41} />
      <Windows xs={bays} y={63} />
      <path
        d="M57 100v-7a8 8 0 0 1 16 0v7M60 100v-7a5 5 0 0 1 10 0v7M60 93h10m-5 0v7"
        fill={WASH}
      />
      {bays
        .filter((x) => x !== 65)
        .map((x) => (
          <path
            key={x}
            transform={`translate(${x} 0)`}
            d="M-4 96v-5a4 4 0 0 1 8 0v5Zm4 0v-9"
            fill={WASH}
          />
        ))}
      <path d="M55 51h20v6H55zm4 0v6m4-6v6m4-6v6m4-6v6" strokeWidth="1" />
    </g>
  )
}

function Villa() {
  return (
    <g fill={PAPER}>
      <path d="M81 41V22h8v20M79 22h12" />
      <path d="M21 53h89v47H21z" />
      <path d="M16 53 48 28h46l21 25Z" fill={WASH} />
      <path d="M28 100V48l24-21 24 21v52Z" />
      <path d="m22 51 30-28 30 28-3 3-27-25-27 25Z" fill={WASH} />
      <circle cx="52" cy="42" r="3" fill={WASH} />
      <Windows xs={[42, 62, 93]} y={55} />
      <path
        d="M31 63h42v8H31zm1 10h40M36 63v8m5-8v8m5-8v8m5-8v8m5-8v8m5-8v8m5-8v8m5-8v8"
        strokeWidth="1"
      />
      <path d="M46 100V79h12v21m-10-10h2M81 93V78h21v15Zm7-15v15m7-15v15m-14-9h21" fill={WASH} />
      <path
        d="M22 100h20v-6a5 5 0 0 0-8-4 7 7 0 0 0-12 3ZM73 100v-4a6 6 0 0 1 10-3 5 5 0 0 1 9 2 4 4 0 0 1 5 5Z"
        fill={WASH}
      />
    </g>
  )
}

function Shop() {
  return (
    <g fill={PAPER}>
      <path d="M19 100V34h92v66M16 34v-4h98v4Z" />
      <Windows xs={[32, 48, 64, 80, 96]} y={41} />
      <path d="M25 95V70h30v25Zm50 0V70h30v25Zm-16 5V70h12v30M40 70v25m50-25v25" fill={WASH} />
      <path d="M15 66l5-9h90l5 9v4H15Z" />
      {[20, 40, 60, 80, 100].map((x) => (
        <path key={x} d={`M${x} 57h10v13H${x}Z`} fill={WASH} />
      ))}
    </g>
  )
}

function Fields() {
  return (
    <>
      <path d="M0 68 33 32l18 17 24-28 55 49v30H0Z" fill={WASH} />
      <path d="m22 44 12-4 8 1m19-3 11-7 9 6 4-5" />
      <path d="M0 58q57 0 130 34v8H0Z" fill={PAPER} />
      <path d="M0 100q63-41 130-40v40Z" fill={WASH} />
      <path d="M28 100q42-27 102-34M52 100q34-23 78-29M78 100q34-19 52-22" />
      <Tree x={34} scale={1.2} />
    </>
  )
}

function Sky() {
  return (
    <g stroke="none">
      <circle cx="92" cy="34" r="23" fill={WASH} />
      <path d="M0 83Q15 53 49 67T130 54V100H0Z" fill={WASH} opacity=".7" />
      <path d="M0 65Q51 91 130 73V100H0Z" fill={WASH} />
    </g>
  )
}

/** Listing cards share four SVG definitions, even in a large collection. */
export function PropertyDrawingDefinitions() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute pointer-events-none">
      <defs>
        <g id="edk-land">
          <Fields />
        </g>
        <g id="edk-house">
          <Villa />
        </g>
        <g id="edk-commercial">
          <Shop />
        </g>
        <g id="edk-apartment">
          <Townhouse />
        </g>
        <g id="edk-sky">
          <Sky />
        </g>
        <g id="edk-trees">
          <Tree x={15} scale={0.85} />
          <Tree x={114} scale={1.15} />
          <path d="M0 100h130" />
        </g>
      </defs>
    </svg>
  )
}

export function PropertyDrawing({ type, className }: { type: PropertyType; className?: string }) {
  const shape =
    type === 'land' || type === 'agricultural'
      ? 'land'
      : type === 'house' || type === 'commercial'
        ? type
        : 'apartment'
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 130 102"
      fill="none"
      stroke={INK}
      strokeWidth="1.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      className={cx('pointer-events-none', className)}
    >
      <use href="#edk-sky" />
      <g opacity=".8">
        <use href={`#edk-${shape}`} />
        <use href="#edk-trees" />
      </g>
    </svg>
  )
}

function Courthouse() {
  return (
    <g fill={PAPER}>
      <path d="M104 149V62h154v87Z" />
      <path d="M109 65V52l18-9h108l18 9v13" fill={WASH} />
      <path d="M133 80V43c0-57 96-57 96 0v37Z" />
      <path
        d="M130 43c0-56 102-56 102 0ZM181 2v41m-28 0c0-24 13-39 28-41 15 2 28 17 28 41"
        fill={WASH}
      />
      <path d="M127 43h108v5H127z" />
      <Windows xs={[144, 160, 181, 202, 218]} y={54} />
      <path d="M91 80 181 48l90 32v5H91Z" />
      <path d="M109 77 181 53l72 24ZM100 85h162v5H100Z" fill={WASH} />
      <circle cx="181" cy="67" r="6" />
      <path d="M181 64v3l3 2" />
      {[112, 138, 164, 198, 224, 250].map((x) => (
        <path
          key={x}
          transform={`translate(${x} 0)`}
          d="M-7 90H7v5H-7ZM-4 95h8l1 42H-5ZM-7 137H7v5H-7Z"
        />
      ))}
      {[125, 151, 181, 211, 237].map((x) => (
        <path
          key={x}
          transform={`translate(${x} 0)`}
          d="M-5 142v-28a5 5 0 0 1 10 0v28ZM0 115v27m-5-27H5"
          fill={WASH}
        />
      ))}
      <path d="M98 142h166v4H98zM93 146h176v4H93zM88 150h186v4H88z" />
    </g>
  )
}

export function Streetscape() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 362 170"
      preserveAspectRatio="xMidYMax meet"
      fill="none"
      stroke={INK}
      strokeWidth="1.4"
      strokeLinejoin="round"
      strokeLinecap="round"
      className="block max-h-full w-full"
    >
      <g stroke="none" fill={WASH}>
        <circle cx="265" cy="60" r="44" />
        <path d="M0 60Q36 61 78 86T178 92T362 57v97H0Z" opacity=".6" />
        <path d="M0 80Q68 68 123 99T247 90T362 70v84H0Z" />
      </g>
      <g opacity=".7">
        <path d="M18 45h56m-46-5h32m244-12h31m-40 5h51M82 21l5 3 6-3m-17 8 4 2 4-2" />
        <g transform="translate(-36 28) scale(1.26)">
          <Townhouse />
        </g>
        <g transform="translate(234 20) scale(1.34)">
          <Townhouse />
        </g>
        <Courthouse />
        <g transform="translate(0 54)">
          <Tree x={16} scale={1.1} />
          <Tree x={79} scale={1.65} />
          <Tree x={99} scale={1.1} />
          <Tree x={273} scale={1.4} />
          <Tree x={345} scale={1.1} />
        </g>
        <path d="M0 154h362m-358 6h90m-62 6h35m41-5h147m15 0h62m-130 5h90" />
      </g>
    </svg>
  )
}
