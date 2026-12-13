# Matiz — contexto del proyecto para las especificaciones

Matiz es un servidor MCP de referencias de diseño **como datos**: captura sitios públicos con
Playwright y los mide (paleta con roles, tipografía con alternativa libre, secciones clasificadas,
composición, DESIGN.md, ADN de marca), y trae un Estudio donde el agente del usuario diseña y mide
pantallas antes de tocar el código. Se instala con `npx -y matiz-mcp` (npm, MIT) y corre en la
máquina del usuario: corpus en `~/.matiz` (`MATIZ_HOME`), SQLite nativo de Node.

## Cómo se especifica aquí

Formato OpenSpec. Lo vigente vive en `openspec/specs/<capacidad>/spec.md`. Un cambio vive en
`openspec/changes/<id>/` con:

- `proposal.md`: por qué, qué cambia, qué no.
- `design.md`: decisiones técnicas con la evidencia que las sostiene.
- `tasks.md`: lista de trabajo verificable.
- `specs/<capacidad>/spec.md`: requisitos que el cambio agrega o modifica (`## ADDED Requirements`,
  `## MODIFIED Requirements`), cada uno con al menos un `#### Scenario:` en forma CUANDO / ENTONCES.

Al terminar un cambio, sus specs se mueven a `openspec/specs/` y el cambio a `openspec/changes/archive/`.

## Reglas del proyecto que toda especificación respeta

1. **Todo dato es real.** Lo que Matiz devuelve se midió o viene de una fuente citada. Si una medida
   no es confiable, se omite; nunca se rellena.
2. **Matiz no llama a ningún modelo.** Diseña el modelo del usuario con los datos de Matiz. Nada de
   API keys ni cuentas.
3. **Nunca se copian catálogos de pago** (Mobbin, Refero…). Solo fuentes públicas: sitios públicos,
   la API pública de Apple, documentación pública.
4. **Las imágenes de terceros no viajan en el paquete de npm.** El paquete lleva medidas y URLs; las
   imágenes se bajan en la máquina del usuario cuando las pide.
5. **Exactitud honesta.** El clasificador se ajusta contra el set de ajuste y se reporta la cifra del
   set de prueba (holdout), que nunca se usa para ajustar reglas.
6. **Sin dependencias nuevas** salvo que el cambio lo justifique por escrito.
7. **Compatibilidad.** Un corpus creado por una versión anterior sigue funcionando: las migraciones
   de la base son aditivas.
8. **Español en descripciones, mensajes y comentarios; código y nombres en inglés.**
9. `pnpm typecheck`, `pnpm test`, `pnpm build` y `pnpm smoke:studio` antes de publicar. Tests de
   contrato con el runner nativo de Node, nunca snapshots.
10. **Publicar = tag `vX.Y.Z`**: el workflow `publish.yml` publica en npm con Trusted Publishing.
