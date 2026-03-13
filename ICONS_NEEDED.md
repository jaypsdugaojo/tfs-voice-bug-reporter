# Icons Required

This extension requires three icon files:

- `icon16.png` (16x16 pixels)
- `icon48.png` (48x48 pixels)
- `icon128.png` (128x128 pixels)

You can create these icons using any image editing tool. Here's a simple way to create them:

## Quick Icon Creation Options:

### Option 1: Use an online icon generator
1. Visit https://www.favicon-generator.org/ or similar tool
2. Upload your logo or design
3. Download the generated icons
4. Rename them to match the required names

### Option 2: Create simple colored squares (for testing)
Use any image editor to create simple colored squares with a microphone emoji or "QA" text.

### Option 3: Use this SVG template
Save the following as an SVG file, then convert to PNG at different sizes:

```svg
<svg width="128" height="128" xmlns="http://www.w3.org/2000/svg">
  <rect width="128" height="128" fill="#667eea" rx="20"/>
  <circle cx="64" cy="50" r="20" fill="white"/>
  <rect x="54" y="70" width="20" height="30" rx="3" fill="white"/>
  <rect x="44" y="95" width="40" height="8" rx="4" fill="white"/>
</svg>
```

Place the icon files in the root directory of the extension alongside manifest.json.
