# Visual Redesign Checklist

Quick reference for safe visual redesign of ANVIKSHAKA-X frontend.

---

## ✅ Safe to Modify (Styling Only)

### Colors & Theme
- [ ] Update Tailwind color palette in `tailwind.config.js`
- [ ] Change tactical colors (sonar-teal, status colors, borders)
- [ ] Modify background colors (canvas, panel, surface)
- [ ] Update text colors (primary, muted, accent)

### Typography
- [ ] Change font families (Geist, Geist Mono, etc.)
- [ ] Adjust font sizes, weights, line heights
- [ ] Modify heading styles (h1, h2, h3)
- [ ] Update code block and monospace styling

### Layout & Spacing
- [ ] Adjust padding, margins, gaps
- [ ] Modify card border radius
- [ ] Change container max-widths
- [ ] Update responsive breakpoints

### UI Components (components/ui/)
- [ ] `Badge.jsx` - colors, sizes, variants
- [ ] `Button.jsx` - styles, hover effects, sizes
- [ ] `Card.jsx` - borders, shadows, backgrounds
- [ ] `Dialog.jsx` - modal styling, animations
- [ ] `Input.jsx` - borders, focus states
- [ ] `Select.jsx` - dropdown styling
- [ ] `Tabs.jsx` - tab colors, active states
- [ ] `BorderBeam.jsx` - animation speed, colors
- [ ] `NumberTicker.jsx` - font, animation
- [ ] `SpotlightCard.jsx` - spotlight effect

### Layout Components
- [ ] `Sidebar.jsx` - width, colors, icons
- [ ] `Navbar.jsx` - height, telemetry badges
- [ ] `TacticalDotGrid.jsx` - dot size, spacing, opacity
- [ ] `TacticalBackground.jsx` - gradient, effects

### Page Layouts
- [ ] `MissionPlanner.jsx` - map/graph ratio, card sizes
- [ ] `Dashboard.jsx` - KPI card layout, chart colors
- [ ] `Maintenance.jsx` - table styling, filters
- [ ] `DoctrineVault.jsx` - document card layout
- [ ] `Analytics.jsx` - chart colors, legend
- [ ] `Chat.jsx` - message styling, terminal look

### React Flow Graph
- [ ] `TacticalGraphNode.jsx` - node size, colors, icons
- [ ] Node status colors (IDLE, RUNNING, DONE, etc.)
- [ ] Edge colors and animations
- [ ] Background grid pattern

---

## ⚠️ DO NOT MODIFY (Functional Logic)

### API & State Management
- ❌ `lib/api.js` - API client, SSE streaming logic
- ❌ `streamMission()` function - buffer handling, event parsing
- ❌ `resumeMission()` function - HITL approval logic
- ❌ All `useState`, `useEffect` hooks in pages
- ❌ Event handlers (onClick, onSubmit, onChange)

### Component Props & Logic
- ❌ Component prop names and types
- ❌ Conditional rendering logic (if/else statements)
- ❌ Data mapping/filtering logic
- ❌ Form validation logic

### React Flow
- ❌ Node data structure
- ❌ Node state transitions (IDLE → RUNNING → DONE)
- ❌ Edge definitions
- ❌ Graph layout algorithm

### Backend
- ❌ All files in `backend/` directory
- ❌ Database models
- ❌ API endpoints
- ❌ LangGraph workflow

---

## 🔍 Must Test After Changes

### Critical Paths
1. **Ctrl+K Command Palette**
   - Press Ctrl+K, palette opens
   - Click any item, navigates to correct page
   - Press Enter on selected item, navigates
   - Preset missions load correct waypoints

2. **Mission Execution**
   - Coastal Patrol completes without approval
   - Nodes transition: IDLE → RUNNING → DONE
   - All 4 tabs populate with real data
   - Command Brief renders formatted Markdown

3. **High-Risk Mission HITL**
   - Deep Sea mission pauses for approval
   - Commander node shows AUTH_HOLD (amber)
   - Approval modal opens with correct data
   - Approve resumes and completes
   - Abort marks node as ERROR

4. **Production Build**
   - `npm run build` passes with zero errors
   - Bundle size under 2 MB
   - No console errors in built app

---

## 📝 Style Guide Examples

### Good (Safe Changes)
```jsx
// BEFORE
<Button className="bg-tactical-sonar-teal hover:bg-tactical-sonar-teal/80">
  Launch Mission
</Button>

// AFTER
<Button className="bg-blue-600 hover:bg-blue-700">
  Launch Mission
</Button>
```

### Bad (Breaking Changes)
```jsx
// BEFORE
<Button onClick={launchMission}>Launch Mission</Button>

// AFTER (DON'T DO THIS)
<Button onClick={() => console.log('clicked')}>Launch Mission</Button>
```

---

## 🎨 Recommended Design Tools

- **Colors:** Use Tailwind color palette generator
- **Icons:** Lucide React (already installed)
- **Charts:** Recharts (customize colors only)
- **Maps:** Leaflet (customize markers/colors only)
- **Markdown:** react-markdown (customize CSS only)

---

## 🚀 Deployment Checklist

- [ ] Run `npm run build` - zero errors
- [ ] Test all 6 pages in production build
- [ ] Test Ctrl+K navigation
- [ ] Test mission execution end-to-end
- [ ] Test Commander approval flow
- [ ] Verify mobile responsiveness
- [ ] Check accessibility (contrast ratios)
- [ ] Update environment variables in Vercel

---

**Last Updated:** 2024-12-24  
**Version:** 2.0.0
