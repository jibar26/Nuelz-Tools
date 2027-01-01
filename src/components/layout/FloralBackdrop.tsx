export function FloralBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* Top-right botanical Tulip cluster */}
      <svg
        viewBox="0 0 380 380"
        fill="none"
        className="absolute -top-8 -right-10 w-[300px] sm:w-[400px] opacity-55 dark:opacity-30"
      >
        {/* Stems & sage leaves */}
        <path
          d="M245 350C240 285 248 230 260 175"
          stroke="#8E996E"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M195 340C188 275 170 225 148 165"
          stroke="#8E996E"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M247 288C210 278 190 250 185 220C218 228 242 252 247 288Z"
          fill="#8E996E"
          fillOpacity="0.45"
        />
        <path
          d="M251 255C290 242 316 218 326 188C290 198 265 222 251 255Z"
          fill="#8E996E"
          fillOpacity="0.35"
        />
        {/* Main Berry & Magenta Tulip */}
        <path
          d="M260 88C236 112 222 140 230 168C238 186 278 188 292 168C304 146 290 112 260 88Z"
          fill="#A23D64"
          fillOpacity="0.38"
        />
        <path
          d="M225 104C220 134 232 174 262 180C248 152 242 126 225 104Z"
          fill="#BC3F9B"
          fillOpacity="0.42"
        />
        <path
          d="M298 106C302 136 288 174 260 180C274 152 280 128 298 106Z"
          fill="#D26C55"
          fillOpacity="0.38"
        />
        {/* Soft Petal Pink Tulip */}
        <path
          d="M148 96C128 116 122 142 134 162C146 176 174 172 180 152C186 132 170 110 148 96Z"
          fill="#E5BED0"
          fillOpacity="0.65"
        />
        <path
          d="M132 114C130 138 142 164 162 166C150 146 144 128 132 114Z"
          fill="#BC3F9B"
          fillOpacity="0.32"
        />
        {/* Warm Marigold accent bud */}
        <circle cx="206" cy="120" r="14" fill="#EDCE62" fillOpacity="0.48" />
        <circle cx="315" cy="132" r="9" fill="#EDCE62" fillOpacity="0.42" />
      </svg>

      {/* Bottom-left botanical Rose bloom */}
      <svg
        viewBox="0 0 380 380"
        fill="none"
        className="absolute -bottom-14 -left-14 w-[280px] sm:w-[370px] opacity-55 dark:opacity-28"
      >
        {/* Rose leaves */}
        <path
          d="M150 220C196 196 244 202 276 230C236 246 188 244 150 220Z"
          fill="#8E996E"
          fillOpacity="0.42"
        />
        <path
          d="M110 185C96 140 112 94 146 66C156 108 144 152 110 185Z"
          fill="#8E996E"
          fillOpacity="0.34"
        />
        {/* Outer rose petals */}
        <circle cx="132" cy="242" r="76" fill="#E5BED0" fillOpacity="0.52" />
        <path
          d="M78 214C96 174 146 164 178 192C208 218 202 268 166 292C126 318 72 294 68 248C66 235 71 224 78 214Z"
          fill="#D26C55"
          fillOpacity="0.28"
        />
        {/* Mid layered rose petals */}
        <path
          d="M98 228C110 196 148 190 170 212C190 232 184 268 156 282C126 296 90 272 94 240C95 235 96 231 98 228Z"
          fill="#A23D64"
          fillOpacity="0.34"
        />
        {/* Inner spiral rose petals */}
        <path
          d="M116 236C124 216 148 214 160 228C172 242 164 264 146 270C128 276 110 258 116 236Z"
          fill="#BC3F9B"
          fillOpacity="0.36"
        />
        <path
          d="M128 242C134 230 148 230 153 240C158 250 149 260 138 258C128 256 124 248 128 242Z"
          fill="#EDCE62"
          fillOpacity="0.5"
        />
        {/* Delicate botanical contour lines */}
        <path
          d="M136 244C140 236 150 238 152 246C154 256 142 264 132 259C120 253 118 236 128 226C140 214 162 218 170 234"
          stroke="#A23D64"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function BrandBloomIcon({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path d="M32 54V32" stroke="#8E996E" strokeWidth="4" strokeLinecap="round" />
      <path d="M32 45C24 45 19 40 19 34C26 34 30 38 32 45Z" fill="#8E996E" />
      <path d="M32 42C40 42 45 37 45 31C38 31 34 35 32 42Z" fill="#8E996E" opacity="0.85" />
      <path
        d="M32 9C25 15 19 21 19 29C19 35 25 39 32 39C39 39 45 35 45 29C45 21 39 15 32 9Z"
        fill="#A23D64"
      />
      <path d="M20 15C19 23 22 33 32 38C25 31 23 22 20 15Z" fill="#BC3F9B" />
      <path d="M44 15C45 23 42 33 32 38C39 31 41 22 44 15Z" fill="#D26C55" />
      <circle cx="32" cy="24" r="4.2" fill="#EDCE62" />
    </svg>
  );
}
