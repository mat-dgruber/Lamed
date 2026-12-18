---
name: Required themes
description: Lamed app must support 4 mandatory themes: Claro, Escuro, Capycro, Alto Contraste — static classes break switching.
type: project
---

Lamed project requires 4 mandatory visual themes: **Claro, Escuro, Capycro, Alto Contraste**.

**Why:** product/spec decision, audit-time the user expects classes/colors validated against all 4 themes.

**How to apply:** during UI/UX reviews flag any static color class that would break theme switching; favor CSS variables / token-based theming over hard-coded colors.
