export function Volcano() {
  return (
    <div className="volcano-wrap" aria-hidden="true">
      <div className="volcano-halo" />
      <div className="volcano-bubble">
        <span>HA</span>
        <span>HA</span>
        <span>HA!</span>
      </div>
      <span className="volcano-emoji e1">😂</span>
      <span className="volcano-emoji e2">🤣</span>
      <span className="volcano-emoji e3">💀</span>
      <span className="volcano-emoji e4">🤪</span>
      <span className="volcano-emoji e5">😏</span>
      <svg className="volcano-svg" viewBox="0 0 360 330" role="presentation">
        {/* lava pool */}
        <ellipse cx="180" cy="304" rx="148" ry="19" fill="#FF4D2E" />
        <ellipse cx="180" cy="302" rx="118" ry="12" fill="#FF8A1F" />
        <ellipse cx="172" cy="300" rx="62" ry="5" fill="#FFD84A" opacity="0.85" />

        {/* volcano body */}
        <path
          d="M28 300 C66 286 96 214 118 144 C128 108 138 92 156 90 L204 90 C222 92 232 108 242 144 C264 214 294 286 332 300 C276 314 84 314 28 300 Z"
          fill="#2A1640"
        />
        <path
          d="M206 92 C222 95 232 110 242 144 C264 214 293 283 328 299 C302 304 273 305 244 300 C244 256 224 190 206 170 C194 157 191 122 198 102 Z"
          fill="#3D215C"
          opacity="0.9"
        />

        {/* lava cap */}
        <path
          d="M128 124 C129 102 140 86 158 86 L202 86 C220 86 232 102 232 124 C225 132 213 128 209 118 C201 136 188 138 180 121 C172 138 159 136 151 118 C147 128 135 132 128 124 Z"
          fill="#FF4D2E"
        />
        <path
          d="M143 104 C158 93 176 97 183 106 C191 95 209 93 220 104 C213 112 202 112 195 108 C187 120 170 120 163 108 C157 112 149 112 143 104 Z"
          fill="#FF8A1F"
        />
        <path d="M149 116 C151 138 149 150 144 160 C153 153 157 139 156 121 Z" fill="#FF4D2E" />
        <path d="M210 117 C211 134 214 145 221 153 C225 141 222 127 218 116 Z" fill="#FF4D2E" />

        {/* eyebrows + laughing eyes */}
        <path d="M121 171 Q141 158 162 169" fill="none" stroke="#FFD84A" strokeWidth="8" strokeLinecap="round" />
        <path d="M198 169 Q219 158 239 171" fill="none" stroke="#FFD84A" strokeWidth="8" strokeLinecap="round" />
        <path d="M128 193 Q142 177 156 193" fill="none" stroke="#FFF7E8" strokeWidth="8" strokeLinecap="round" />
        <path d="M204 193 Q218 177 232 193" fill="none" stroke="#FFF7E8" strokeWidth="8" strokeLinecap="round" />

        {/* cheeks */}
        <circle cx="118" cy="216" r="10" fill="#FF7AA8" opacity="0.85" />
        <circle cx="242" cy="216" r="10" fill="#FF7AA8" opacity="0.85" />

        {/* laughing mouth */}
        <path
          d="M148 210 Q180 226 212 210 C210 254 198 276 180 276 C162 276 150 254 148 210 Z"
          fill="#1B0F2B"
        />
        <path d="M160 218 Q180 225 200 218 L197 228 Q180 233 163 228 Z" fill="#FFF7E8" />
        <ellipse cx="180" cy="263" rx="14" ry="8" fill="#FF7AA8" />

        {/* little laugh ticks */}
        <path d="M84 202 L68 194 M90 188 L78 176 M276 202 L292 194 M270 188 L282 176" fill="none" stroke="#FFD84A" strokeWidth="5" strokeLinecap="round" />
      </svg>
    </div>
  );
}
