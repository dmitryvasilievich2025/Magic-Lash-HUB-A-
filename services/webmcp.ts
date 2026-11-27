import { Course, Language, Skill, TabType, UserRole } from '../types';
import { skillsForRole } from './skills';

export interface WebMCPToolCallResult {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

export interface WebMCPToolDescriptor {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
  execute: (args: Record<string, any>) => Promise<WebMCPToolCallResult> | WebMCPToolCallResult;
}

interface NavigatorModelContext {
  registerTool?: (tool: WebMCPToolDescriptor) => void;
  unregisterTool?: (name: string) => void;
  provideContext?: (context: { tools: WebMCPToolDescriptor[] }) => void;
  clearContext?: () => void;
}

export interface WebMCPConfig {
  role: UserRole;
  lang: Language;
  courses: Course[];
  skills: Skill[];
  onNavigate: (tab: TabType) => void;
  onSetActiveCourse: (courseId: string) => void;
}

const ALLOWED_TABS_BY_ROLE: Record<UserRole, TabType[]> = {
  guest: ['showcase', 'guest-chat'],
  student: ['showcase', 'my-courses', 'live-assistant', 'finance'],
  specialist: ['showcase', 'specialist-dashboard', 'live-assistant', 'courses-admin', 'finance'],
  admin: ['showcase', 'specialist-dashboard', 'live-assistant', 'courses-admin', 'ai-lab', 'skills', 'access', 'finance'],
};

const getModelContext = (): NavigatorModelContext | null => {
  if (typeof navigator === 'undefined') return null;
  return ((navigator as any).modelContext as NavigatorModelContext) ?? null;
};

export const isWebMCPSupported = (): boolean => {
  const mc = getModelContext();
  return Boolean(mc && (typeof mc.registerTool === 'function' || typeof mc.provideContext === 'function'));
};

export const WEBMCP_TOOL_NAMES = [
  'list_programs',
  'open_program_details',
  'navigate_hub',
  'get_hub_skills_summary',
] as const;

const jsonResult = (data: unknown, isError = false): WebMCPToolCallResult => ({
  content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  ...(isError ? { isError: true } : {}),
});

export function syncWebMCPTools(config: WebMCPConfig): () => void {
  const mc = getModelContext();
  if (!mc) return () => {};

  const { role, courses, skills, onNavigate, onSetActiveCourse } = config;
  const isStaff = role === 'admin' || role === 'specialist';
  const visibleCourses = courses.filter(c => c.isPublished || isStaff);
  const allowedTabs = ALLOWED_TABS_BY_ROLE[role] || ['showcase'];

  const tools: WebMCPToolDescriptor[] = [
    {
      name: 'list_programs',
      description: 'List educational programs and courses currently available on Magic Lash HUB.',
      inputSchema: {
        type: 'object',
        properties: {
          includeUnpublished: {
            type: 'boolean',
            description: 'Include draft programs (honored only for staff/admin roles).',
          },
        },
      },
      execute: (args) => {
        const list = (args?.includeUnpublished && isStaff) ? courses : visibleCourses;
        return jsonResult({
          role,
          count: list.length,
          programs: list.map(c => ({
            id: c.id,
            title: c.title,
            price: c.price ?? 0,
            currency: c.currency || 'USD',
            isPublished: Boolean(c.isPublished),
            description: c.description || '',
            sectionsCount: c.sections?.length ?? 0,
          })),
        });
      },
    },
    {
      name: 'open_program_details',
      description: 'Open the program showcase and select a specific program by id or title query.',
      inputSchema: {
        type: 'object',
        properties: {
          courseId: { type: 'string', description: 'Exact ID of the course.' },
          query: { type: 'string', description: 'Partial course title to match.' },
        },
      },
      execute: (args) => {
        const courseId = typeof args?.courseId === 'string' ? args.courseId.trim() : '';
        const q = typeof args?.query === 'string' ? args.query.trim().toLowerCase() : '';
        const match = visibleCourses.find(c =>
          (courseId && c.id === courseId) ||
          (q && c.title.toLowerCase().includes(q))
        );
        if (!match) {
          return jsonResult({ ok: false, error: 'Program not found for current access level.' }, true);
        }
        onSetActiveCourse(match.id);
        onNavigate('showcase');
        return jsonResult({ ok: true, selectedCourse: { id: match.id, title: match.title } });
      },
    },
    {
      name: 'navigate_hub',
      description: `Navigate Magic Lash HUB UI to an allowed workspace section for the current role (${allowedTabs.join(', ')}).`,
      inputSchema: {
        type: 'object',
        properties: {
          tab: {
            type: 'string',
            enum: allowedTabs,
            description: 'Target tab identifier.',
          },
        },
        required: ['tab'],
      },
      execute: (args) => {
        const target = args?.tab as TabType;
        if (!allowedTabs.includes(target)) {
          return jsonResult({
            ok: false,
            error: `Tab "${String(target)}" is not allowed for role "${role}".`,
            allowedTabs,
          }, true);
        }
        onNavigate(target);
        return jsonResult({ ok: true, navigatedTo: target, role });
      },
    },
  ];

  if (isStaff) {
    tools.push({
      name: 'get_hub_skills_summary',
      description: 'Return enabled ARI skill routines permitted for the signed-in staff or admin role.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      execute: () => {
        const active = skillsForRole(skills, role);
        return jsonResult({
          role,
          skillsCount: active.length,
          skills: active.map(s => ({
            id: s.id,
            title: s.title,
            description: s.description,
            risk: s.risk,
            actions: s.actions,
          })),
        });
      },
    });
  }

  const registeredNames: string[] = [];

  if (typeof mc.registerTool === 'function') {
    for (const tool of tools) {
      try {
        mc.unregisterTool?.(tool.name);
      } catch {
        // Ignore if tool wasn't previously registered
      }
      try {
        mc.registerTool(tool);
        registeredNames.push(tool.name);
      } catch (err) {
        console.warn(`[WebMCP] Could not register tool "${tool.name}":`, err);
      }
    }
  } else if (typeof mc.provideContext === 'function') {
    try {
      mc.provideContext({ tools });
      tools.forEach(t => registeredNames.push(t.name));
    } catch (err) {
      console.warn('[WebMCP] provideContext failed:', err);
    }
  }

  return () => {
    if (typeof mc.unregisterTool === 'function') {
      registeredNames.forEach(name => {
        try {
          mc.unregisterTool?.(name);
        } catch {
          // Ignore cleanup errors
        }
      });
    } else if (typeof mc.clearContext === 'function') {
      try {
        mc.clearContext();
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}
