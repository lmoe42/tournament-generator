# Agent Guidelines for tournament-generator

## Project Overview

- **Type**: React + TypeScript web application
- **Framework**: Vite
- **Testing**: Vitest
- **UI Library**: Material-UI (MUI)
- **Routing**: React Router
- **State**: React hooks (useState, useEffect)
- **Persistence**: localStorage

---

## Build, Lint, and Test Commands

### Development

```bash
npm start          # Start Vite dev server (http://localhost:5173)
```

### Building

```bash
npm run build      # Run TypeScript compiler + Vite build
npm run preview    # Preview production build
```

### Testing

```bash
npm test                    # Run all tests (watch mode)
npm test -- --run          # Run tests once (CI mode)
npm test resultCalculation  # Run single test file (partial match)
npm test src/tests/resultCalculation.test.ts  # Run specific test file
```

### Linting & Formatting

```bash
npx eslint src/             # Lint source files
npx prettier --write src/   # Format source files
```

---

## Code Style Guidelines

### TypeScript Configuration

- **Strict mode enabled** in `tsconfig.json`
- Base URL: `src` (use absolute imports like `import { X } from 'types'`)
- Target: ESNext
- JSX: react-jsx

### Prettier Rules (from `.prettierrc.json`)

```json
{
  "singleQuote": true,
  "semi": true,
  "trailingComma": "all",
  "printWidth": 120,
  "tabWidth": 2,
  "bracketSpacing": true
}
```

### ESLint Configuration

- Extends: `eslint:recommended`, `plugin:react/recommended`, `plugin:@typescript-eslint/recommended`
- Parser: `@typescript-eslint/parser`
- **Note**: `@typescript-eslint/no-non-null-assertion` is disabled (be careful with `!`)

---

## Naming Conventions

| Type             | Convention                  | Example                                  |
| ---------------- | --------------------------- | ---------------------------------------- |
| Components       | PascalCase                  | `TournamentStrongman`, `EventsModal`     |
| Types/Interfaces | PascalCase                  | `Tournament`, `StrongmanEvent`           |
| Enums            | PascalCase                  | `TournamentTypes.STRONGMAN`              |
| Functions        | camelCase                   | `calculatePoints`, `saveTournament`      |
| Variables        | camelCase                   | `existingTournaments`, `eventResults`    |
| Files            | kebab-case                  | `resultCalculation.ts`, `persistance.ts` |
| React hooks      | camelCase with `use` prefix | `useState`, `useParticipants`            |

---

## Import Organization

### Order (top to bottom)

1. External libraries (React, React Router)
2. MUI components/icons
3. Internal imports (use path aliases)
   - `'types'` → `src/types`
   - `'logic/*'` → `src/logic/*`
   - `'components/*'` → `src/components/*`

### Example

```typescript
import React from 'react';
import { useParams } from 'react-router-dom';
import { Box, Button, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { Tournament, StrongmanEvent } from 'types';
import { calculatePoints } from 'logic/resultCalculation';
import { saveTournament } from 'logic/persistance';
import TournamentStrongman from 'components/TournamentStrongman';
```

---

## Component Patterns

### Functional Components

```typescript
import React from 'react';

interface ComponentNameProps {
  prop1: string;
  prop2?: number;
}

const ComponentName: React.FC<ComponentNameProps> = ({ prop1, prop2 = 10 }) => {
  // hooks at top
  const [state, setState] = useState<string>('');

  // handlers
  const handleAction = () => {
    /* ... */
  };

  // render
  return <div>{prop1}</div>;
};

export default ComponentName;
```

### Using MUI with TypeScript

- Use `sx` prop for inline styles or `makeStyles` for reusable styles
- Theme typing: `Theme` from `@mui/material/styles`

---

## Type Definitions

### Use Enums for Fixed Values

```typescript
export enum TournamentTypes {
  STRONGMAN = 'Strongman',
}

export enum StrongmanEventTypes {
  WEIGHT = 'weight',
  REPS = 'reps',
  TIME_S = 'time for speed',
  TIME_E = 'time for endurance',
  CUSTOM = 'custom',
}
```

### Use Type Aliases for Records

```typescript
export type EndResult = Record<string, Placing>;
export type EventResult = Record<string, Score>;
export type EventResults = Record<string, EventResult>;
```

---

## Error Handling

### LocalStorage Access

Always handle potential parse errors:

```typescript
const getData = () => {
  try {
    return JSON.parse(localStorage.getItem('key') || '[]');
  } catch (e) {
    console.error('Failed to parse', e);
    return [];
  }
};
```

### Input Validation

- Validate user input before processing
- Use type guards when necessary
- Handle optional properties with proper defaults

---

## Testing Guidelines

### Test File Naming

- Pattern: `*.test.ts` or `*.test.tsx`
- Location: Same directory as source, or `src/tests/`

### Test Structure

```typescript
import { describe, expect, it } from 'vitest';

describe('ModuleName', () => {
  describe('functionName', () => {
    it('should do something specific', () => {
      const result = functionName(input);
      expect(result).toEqual(expected);
    });
  });
});
```

### Test Best Practices

- Test one thing per `it` block
- Use descriptive test names
- Test edge cases (empty arrays, zeros, duplicates)
- Group related tests with `describe`

### Component (UI) Tests

UI behaviour is testable here: Vitest runs in `jsdom` and React Testing Library is installed.
Do not declare an acceptance criterion untestable just because it is about the UI.

- Use `render`, `screen` and `fireEvent` from `@testing-library/react` in a `*.test.tsx` file.
- Wrap route components (those using `useParams`) in a `MemoryRouter` with the matching route.
- Seed state through localStorage (`saveTournament` or `localStorage.setItem`) before rendering.
- Query by role and accessible name (`getByRole('button', { name: '...' })`), not by CSS class.
- Leave only what jsdom really cannot do to manual checks: real touch/pointer drag gestures, layout
  and visual appearance. Say exactly which part is manual and why.

---

## File Organization

```
src/
├── components/      # React components
├── logic/           # Business logic (pure functions)
├── types/           # TypeScript types, interfaces, enums
├── tests/           # Test files
├── App.tsx          # Root component
├── Routes.tsx       # Route definitions
└── main.tsx        # Entry point
```

---

## Common Patterns

### State with Persistence

```typescript
const [data, setData] = useState<T>(initialValue);

const updateData = (newValue: T) => {
  setData(newValue);
  saveToLocalStorage(newValue);
};
```

### Conditional Rendering

```typescript
{
  condition && <Component />;
}
{
  condition ? <TrueComponent /> : <FalseComponent />;
}
```

### Event Handler Typing

```typescript
const handleClick = (event: React.MouseEvent<HTMLElement>) => {};
const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {};
```

---

## Important Notes

1. **No non-null assertions**: Avoid `!` operator unless absolutely certain
2. **Strict null checks**: Always handle `undefined` and `null` cases
3. **localStorage**: Data is persisted in browser localStorage - no backend
4. **Path aliases**: Use `src` as base URL for imports

<!-- configure-agentic-behavior:start -->
## Agent working agreement

Configured with the `configure-agentic-behavior` skill on 2026-11-16. Re-run that
skill to change it. These rules override the global defaults for this repository.

### Autonomy
- Small, local, clearly specified changes: act, then report. Everything else:
  propose a plan and wait for approval.
- Always ask first before touching: the persisted data shape (`src/logic/persistence.ts`
  and the stored types in `src/types/`), because changes can break tournaments already
  saved in users' localStorage.

### Version control
- Commits: commit each verified step on a feature branch without asking.
- Commit messages: Conventional Commits (`feat(scope): ...`, `fix(scope): ...`).
- Branches: never commit to `main`; if on `main`, create a feature branch first.
- Never push without asking.

### Testing
- Bug fixes start with a failing test that reproduces the bug.

### Definition of done
Before reporting a change as done, run:
- `npx eslint src/`: lint
- `npm test -- --run`: Vitest suite, single run
- `npm run build`: TypeScript type check (`tsc`) and Vite production build

### Off-limits
- `dist/`: build output, regenerate with `npm run build`.
- `node_modules/`: installed dependencies; change `package.json` via npm instead.
- `package-lock.json`: never edit by hand; update only through npm commands.
<!-- configure-agentic-behavior:end -->
