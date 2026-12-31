'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { getApiErrorMessage } from '@/app/utils/api-error-message';
import { useTranslation } from '@/hooks/useTranslation';
import type { TFunction } from 'i18next';
import type {
  BackendEdge,
  BackendNode,
  WorkflowNodeConfig,
  WorkflowNodeData,
} from '@/app/types/chatbot-workflow';
import { useChatbotWorkflowQuery, useSaveChatbotWorkflowMutation } from '@/hooks/apiHooks/useChatbotWorkflows';
import { useParams, useRouter } from 'next/navigation';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type Connection,
  type NodeTypes,
  Handle,
  Position,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { Loader2, Save, ArrowLeft, Trash2, Play, Square, GitBranch, Zap, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTemaEscuro } from '@/hooks/useTemaEscuro';
import { NODE_COLORS, NODE_COLORS_ESCURO, NODE_TEXT_COLORS, NODE_TEXT_COLORS_ESCURO } from './node-colors';

/** As cores vão em `style` (e em prop do React Flow), onde `dark:` não alcança. */
function useNodeColors() {
  const escuro = useTemaEscuro();
  return {
    escuro,
    cores: escuro ? NODE_COLORS_ESCURO : NODE_COLORS,
    textos: escuro ? NODE_TEXT_COLORS_ESCURO : NODE_TEXT_COLORS,
  };
}

function getActionTypes(t: TFunction) {
  return [
    {
      value: 'GET_AVAILABILITY',
      label: t('chatbotWorkflowEditor.actionTypes.getAvailability.label'),
      description: t('chatbotWorkflowEditor.actionTypes.getAvailability.description'),
    },
    {
      value: 'GENERATE_AI_REPLY',
      label: t('chatbotWorkflowEditor.actionTypes.generateAiReply.label'),
      description: t('chatbotWorkflowEditor.actionTypes.generateAiReply.description'),
    },
    {
      value: 'SEND_MESSAGE',
      label: t('chatbotWorkflowEditor.actionTypes.sendMessage.label'),
      description: t('chatbotWorkflowEditor.actionTypes.sendMessage.description'),
    },
    {
      value: 'CREATE_CONSULTATION',
      label: t('chatbotWorkflowEditor.actionTypes.createConsultation.label'),
      description: t('chatbotWorkflowEditor.actionTypes.createConsultation.description'),
    },
    {
      value: 'NOTIFY_TEAM',
      label: t('chatbotWorkflowEditor.actionTypes.notifyTeam.label'),
      description: t('chatbotWorkflowEditor.actionTypes.notifyTeam.description'),
    },
    {
      value: 'PAUSE_BOT',
      label: t('chatbotWorkflowEditor.actionTypes.pauseBot.label'),
      description: t('chatbotWorkflowEditor.actionTypes.pauseBot.description'),
    },
    {
      value: 'WAIT_REPLY',
      label: t('chatbotWorkflowEditor.actionTypes.waitReply.label'),
      description: t('chatbotWorkflowEditor.actionTypes.waitReply.description'),
    },
  ];
}

type WorkflowFlowNode = Node<WorkflowNodeData>;
type WorkflowNodeProps = NodeProps<WorkflowFlowNode>;

function getNodeData(nodeData: unknown): WorkflowNodeData {
  return (nodeData as WorkflowNodeData | undefined) ?? {};
}

function getNodeConfig(nodeData: unknown): WorkflowNodeConfig {
  return getNodeData(nodeData).config ?? {};
}

function NodeChip({ type, label }: { type: string; label: string }) {
  const { cores, textos } = useNodeColors();
  const bg = cores[type] || '#666';
  const fg = textos[type] || '#fff';
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold"
      style={{ background: bg, color: fg }}
    >
      {label}
    </span>
  );
}

function TriggerNode({ data }: WorkflowNodeProps) {
  const { t } = useTranslation();
  const { cores } = useNodeColors();
  return (
    <div
      className="rounded-xl border-2 shadow-md px-4 py-2.5 min-w-[160px] bg-card"
      style={{ borderColor: cores.trigger }}
    >
      <Handle type="source" position={Position.Bottom} style={{ background: cores.trigger }} />
      <div className="flex items-center gap-2">
        <Play className="w-3.5 h-3.5 shrink-0" style={{ color: cores.trigger }} />
        <span className="text-xs font-semibold" style={{ color: cores.trigger }}>
          {getNodeData(data).label || t('chatbotWorkflowEditor.nodeTypes.trigger')}
        </span>
      </div>
    </div>
  );
}

function ConditionNode({ data }: WorkflowNodeProps) {
  const { t } = useTranslation();
  const { cores, escuro } = useNodeColors();
  const branches = getNodeConfig(data).branches ?? [];
  return (
    <div
      className="rounded-xl border-2 shadow-md px-4 py-2.5 min-w-[190px] bg-card"
      style={{ borderColor: cores.condition }}
    >
      <Handle type="target" position={Position.Top} style={{ background: cores.condition }} />
      <div className="flex items-center gap-2 mb-1">
        <GitBranch className="w-3.5 h-3.5 shrink-0" style={{ color: cores.condition }} />
        <span className="text-xs font-semibold" style={{ color: escuro ? cores.condition : '#8a6d00' }}>
          {getNodeData(data).label || t('chatbotWorkflowEditor.nodeTypes.condition')}
        </span>
      </div>
      {branches.length > 0 && (
        <div
          className="text-xs text-muted-foreground space-y-0.5 border-t border-dashed pt-1"
          style={{ borderColor: `${cores.condition}40` }}
        >
          {branches.map((b, i) => (
            <div key={i} className="font-mono">
              {b.value} → {b.target}
            </div>
          ))}
        </div>
      )}
      <Handle type="source" position={Position.Bottom} style={{ background: cores.condition }} />
    </div>
  );
}

function ActionNode({ data }: WorkflowNodeProps) {
  const { t } = useTranslation();
  const { cores } = useNodeColors();
  const actionType = getNodeConfig(data).action_type || '?';
  const actionDef = getActionTypes(t).find((a) => a.value === actionType);
  return (
    <div
      className="rounded-xl border-2 shadow-md px-4 py-2.5 min-w-[170px] bg-card"
      style={{ borderColor: cores.action }}
    >
      <Handle type="target" position={Position.Top} style={{ background: cores.action }} />
      <div className="flex items-center gap-2">
        <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: cores.action }} />
        <span className="text-xs font-semibold" style={{ color: cores.action }}>
          {getNodeData(data).label || t('chatbotWorkflowEditor.nodeTypes.action')}
        </span>
      </div>
      {actionDef && <div className="text-xs text-muted-foreground mt-0.5">{actionDef.label}</div>}
      <Handle type="source" position={Position.Bottom} style={{ background: cores.action }} />
    </div>
  );
}

function EndNode({ data }: WorkflowNodeProps) {
  const { t } = useTranslation();
  const { cores } = useNodeColors();
  return (
    <div
      className="rounded-xl border-2 shadow-md px-4 py-2.5 min-w-[110px] bg-card"
      style={{ borderColor: cores.end }}
    >
      <Handle type="target" position={Position.Top} style={{ background: cores.end }} />
      <div className="flex items-center gap-2">
        <Square className="w-3.5 h-3.5 shrink-0" style={{ color: cores.end }} />
        <span className="text-xs font-semibold" style={{ color: cores.end }}>
          {getNodeData(data).label || t('chatbotWorkflowEditor.nodeTypes.end')}
        </span>
      </div>
    </div>
  );
}

const nodeTypes: NodeTypes = {
  trigger: TriggerNode,
  condition: ConditionNode,
  action: ActionNode,
  end: EndNode,
};

function toReactFlowNodes(backendNodes: BackendNode[]): WorkflowFlowNode[] {
  return backendNodes.map((n) => ({
    id: n.node_key,
    type: n.node_type,
    position: { x: n.position_x ?? 0, y: n.position_y ?? 0 },
    data: { label: n.label, config: n.config },
  }));
}

function toReactFlowEdges(backendEdges: BackendEdge[]): Edge[] {
  return backendEdges.map((e, i) => ({
    id: `e-${e.source_node}-${e.target_node}-${i}`,
    source: e.source_node,
    target: e.target_node,
    label: e.condition || undefined,
    animated: true,
    style: { strokeWidth: 2, stroke: '#7fa48e' },
  }));
}

function toBackendNodes(rfNodes: WorkflowFlowNode[]): BackendNode[] {
  return rfNodes.map((n) => ({
    node_type: n.type || 'action',
    node_key: n.id,
    label: getNodeData(n.data).label ?? undefined,
    config: getNodeConfig(n.data),
    position_x: Math.round(n.position.x),
    position_y: Math.round(n.position.y),
  }));
}

function toBackendEdges(rfEdges: Edge[]): BackendEdge[] {
  return rfEdges.map((e) => ({
    source_node: e.source,
    target_node: e.target,
    condition: (e.label as string) || undefined,
  }));
}

const NODE_PALETTE = [
  { type: 'condition', icon: GitBranch },
  { type: 'action', icon: Zap },
  { type: 'end', icon: Square },
] as const;

export default function WorkflowEditor() {
  const { t } = useTranslation();
  const params = useParams();
  const router = useRouter();
  const { cores, escuro } = useNodeColors();
  const workflowId = typeof params?.id === 'string' ? params.id : '';

  const [workflowName, setWorkflowName] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [selectedNode, setSelectedNode] = useState<WorkflowFlowNode | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const [nodes, setNodes, onNodesChange] = useNodesState<WorkflowFlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const { data: workflowData, isLoading: loading, isError } = useChatbotWorkflowQuery(workflowId);
  const saveMutation = useSaveChatbotWorkflowMutation(workflowId);
  const saving = saveMutation.isPending;

  useEffect(() => {
    if (!workflowId) {
      toast.error(t('chatbotWorkflowEditor.toasts.invalidWorkflow'));
    }
  }, [workflowId, t]);

  useEffect(() => {
    if (isError) toast.error(t('chatbotWorkflowEditor.toasts.loadError'));
  }, [isError, t]);

  useEffect(() => {
    if (!workflowData) return;
    setWorkflowName(workflowData.name);
    setIsActive(workflowData.is_active);
    setNodes(toReactFlowNodes(workflowData.nodes ?? []));
    setEdges(toReactFlowEdges(workflowData.edges ?? []));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowData]);

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            animated: true,
            style: { strokeWidth: 2, stroke: '#7fa48e' },
          },
          eds,
        ),
      );
    },
    [setEdges],
  );

  const handleNodeClick = useCallback((_: React.MouseEvent, node: WorkflowFlowNode) => {
    setSelectedNode(node);
    setSheetOpen(true);
  }, []);

  const handleSave = async () => {
    try {
      await saveMutation.mutateAsync({
        name: workflowName,
        is_active: isActive,
        nodes: toBackendNodes(nodes),
        edges: toBackendEdges(edges),
      });
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, t('chatbotWorkflowEditor.toasts.saveError')));
    }
  };

  const addNode = (type: string) => {
    const key = `${type}_${Date.now()}`;
    const newNode: WorkflowFlowNode = {
      id: key,
      type,
      position: { x: 250, y: 200 + nodes.length * 90 },
      data: {
        label: t(`chatbotWorkflowEditor.newNodeLabel.${type === 'condition' || type === 'end' ? type : 'action'}`),
        config:
          type === 'action'
            ? { action_type: 'GENERATE_AI_REPLY' }
            : type === 'condition'
              ? { variable: 'intent', branches: [] }
              : {},
      },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const deleteSelectedNode = () => {
    if (!selectedNode) return;
    setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
    setEdges((eds) => eds.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id));
    setSelectedNode(null);
    setSheetOpen(false);
  };

  const updateNodeData = (field: string, value: unknown) => {
    if (!selectedNode) return;
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== selectedNode.id) return n;
        return { ...n, data: { ...n.data, [field]: value } };
      }),
    );
    setSelectedNode((prev) => (prev ? { ...prev, data: { ...prev.data, [field]: value } } : prev));
  };

  const updateNodeConfig = (key: string, value: unknown) => {
    if (!selectedNode) return;
    const currentConfig = getNodeConfig(selectedNode.data);
    updateNodeData('config', { ...currentConfig, [key]: value });
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-96">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const nodeConfig = getNodeConfig(selectedNode?.data);

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      {/* Toolbar */}
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push('/chatbot-workflows')}
          className="gap-1"
        >
          <ArrowLeft className="w-4 h-4" /> {t('chatbotWorkflowEditor.toolbar.back')}
        </Button>
        <Input
          value={workflowName}
          onChange={(e) => setWorkflowName(e.target.value)}
          className="w-64 h-9"
          placeholder={t('chatbotWorkflowEditor.toolbar.namePlaceholder')}
        />
        {isActive ? (
          <Badge className="bg-primary/10 text-primary border-primary/20 gap-1">
            <CheckCircle2 className="w-3 h-3" /> {t('chatbotWorkflowEditor.toolbar.active')}
          </Badge>
        ) : (
          <Badge variant="secondary" className="text-muted-foreground">
            {t('chatbotWorkflowEditor.toolbar.inactive')}
          </Badge>
        )}
        <div className="flex-1" />
        <Button onClick={handleSave} disabled={saving} className="bg-primary gap-1.5">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {t('chatbotWorkflowEditor.toolbar.save')}
        </Button>
      </div>

      {/* Layout: palette + canvas */}
      <div className="flex flex-1 gap-3 overflow-hidden">
        {/* Node palette */}
        <div className="w-44 shrink-0 flex flex-col gap-2">
          <p className="text-xs font-semibold text-muted-foreground px-1">{t('chatbotWorkflowEditor.addNode')}</p>
          <TooltipProvider>
            {NODE_PALETTE.map((item) => {
              const Icon = item.icon;
              return (
                <Tooltip key={item.type}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => addNode(item.type)}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors w-full text-left',
                        'hover:bg-muted/60 border-border',
                      )}
                    >
                      <span
                        className="flex size-6 items-center justify-center rounded shrink-0"
                        style={{ background: `${cores[item.type]}18` }}
                      >
                        <Icon className="w-3.5 h-3.5" style={{ color: cores[item.type] }} />
                      </span>
                      <span className="text-foreground text-xs">{t(`chatbotWorkflowEditor.nodeTypes.${item.type}`)}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="text-xs">
                    {t(`chatbotWorkflowEditor.palette.${item.type}`)}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </TooltipProvider>

          <Separator className="my-1" />
          <p className="text-xs text-muted-foreground/70 px-1 leading-relaxed">
            {t('chatbotWorkflowEditor.hint')}
          </p>

          {/* Legend */}
          <div className="space-y-1.5 mt-1">
            <p className="text-xs font-semibold text-muted-foreground px-1">{t('chatbotWorkflowEditor.legend')}</p>
            {Object.entries(cores).map(([type, color]) => (
              <div key={type} className="flex items-center gap-2 px-1">
                <div className="size-2.5 rounded-sm shrink-0" style={{ background: color }} />
                <span className="text-xs text-muted-foreground">{t(`chatbotWorkflowEditor.nodeTypes.${type}`)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Canvas */}
        <div className="flex-1 border rounded-xl overflow-hidden bg-muted/20">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={handleNodeClick}
            nodeTypes={nodeTypes}
            fitView
            deleteKeyCode="Delete"
            colorMode={escuro ? 'dark' : 'light'}
          >
            <Background color={escuro ? '#34453d' : '#e0e6ed'} gap={18} />
            <Controls />
            <MiniMap
              nodeColor={(n) => cores[n.type || ''] || '#999'}
              className="!bg-card !border !border-border"
            />
          </ReactFlow>
        </div>
      </div>

      {/* Config Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-[380px] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              {selectedNode && (
                <NodeChip
                  type={selectedNode.type || ''}
                  label={t(`chatbotWorkflowEditor.nodeTypes.${selectedNode.type || 'action'}`)}
                />
              )}
              {t('chatbotWorkflowEditor.sheet.title')}
            </SheetTitle>
            <SheetDescription className="sr-only">{t('chatbotWorkflowEditor.sheet.description')}</SheetDescription>
          </SheetHeader>

          {selectedNode && (
            <div className="space-y-4 mt-4">
              <div>
                <Label>{t('chatbotWorkflowEditor.sheet.label')}</Label>
                <Input
                  className="mt-1.5"
                  value={getNodeData(selectedNode.data).label || ''}
                  onChange={(e) => updateNodeData('label', e.target.value)}
                />
              </div>

              <div className="flex gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground">{t('chatbotWorkflowEditor.sheet.type')}</Label>
                  <p className="text-sm text-foreground mt-0.5">
                    {t(`chatbotWorkflowEditor.nodeTypes.${selectedNode.type || 'action'}`)}
                  </p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">{t('chatbotWorkflowEditor.sheet.key')}</Label>
                  <p className="text-xs text-muted-foreground font-mono mt-0.5 break-all">{selectedNode.id}</p>
                </div>
              </div>

              {selectedNode.type === 'action' && (
                <>
                  <Separator />
                  <div>
                    <Label>{t('chatbotWorkflowEditor.sheet.actionType')}</Label>
                    <Select
                      value={(nodeConfig.action_type as string) || ''}
                      onValueChange={(v) => updateNodeConfig('action_type', v)}
                    >
                      <SelectTrigger className="mt-1.5">
                        <SelectValue placeholder={t('chatbotWorkflowEditor.sheet.select')} />
                      </SelectTrigger>
                      <SelectContent>
                        {getActionTypes(t).map((a) => (
                          <SelectItem key={a.value} value={a.value}>
                            <div>
                              <p className="font-medium">{a.label}</p>
                              <p className="text-xs text-muted-foreground">{a.description}</p>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {nodeConfig.action_type === 'SEND_MESSAGE' && (
                    <div>
                      <Label>{t('chatbotWorkflowEditor.sheet.messageText')}</Label>
                      <textarea
                        className="w-full border border-border rounded-md p-2 text-sm min-h-[80px] mt-1.5 bg-background"
                        value={nodeConfig.params?.text || ''}
                        onChange={(e) =>
                          updateNodeConfig('params', { ...(nodeConfig.params ?? {}), text: e.target.value })
                        }
                      />
                    </div>
                  )}

                  {nodeConfig.action_type === 'GET_AVAILABILITY' && (
                    <div>
                      <Label>{t('chatbotWorkflowEditor.sheet.daysAhead')}</Label>
                      <Input
                        type="number"
                        className="mt-1.5"
                        value={nodeConfig.params?.days_ahead || 4}
                        onChange={(e) =>
                          updateNodeConfig('params', {
                            ...(nodeConfig.params ?? {}),
                            days_ahead: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                  )}

                  {nodeConfig.action_type === 'NOTIFY_TEAM' && (
                    <div>
                      <Label>{t('chatbotWorkflowEditor.sheet.notifyMessage')}</Label>
                      <Input
                        className="mt-1.5"
                        value={nodeConfig.params?.message || ''}
                        onChange={(e) =>
                          updateNodeConfig('params', { ...(nodeConfig.params ?? {}), message: e.target.value })
                        }
                      />
                    </div>
                  )}

                  <div>
                    <Label>
                      {t('chatbotWorkflowEditor.sheet.outputVar')} <span className="text-muted-foreground text-xs font-normal">(output_var)</span>
                    </Label>
                    <Input
                      className="mt-1.5"
                      value={(nodeConfig.output_var as string) || ''}
                      onChange={(e) => updateNodeConfig('output_var', e.target.value)}
                      placeholder="Ex: availabilityContext"
                    />
                  </div>
                </>
              )}

              {selectedNode.type === 'condition' && (
                <>
                  <Separator />
                  <div>
                    <Label>{t('chatbotWorkflowEditor.sheet.conditionVar')}</Label>
                    <Input
                      className="mt-1.5"
                      value={(nodeConfig.variable as string) || 'intent'}
                      onChange={(e) => updateNodeConfig('variable', e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground mt-1">{t('chatbotWorkflowEditor.sheet.commonValues')}</p>
                  </div>
                  <div>
                    <Label>
                      {t('chatbotWorkflowEditor.sheet.branches')} <span className="text-muted-foreground text-xs font-normal">(JSON)</span>
                    </Label>
                    <textarea
                      className="w-full border border-border rounded-md p-2 text-xs font-mono min-h-[120px] mt-1.5 bg-background"
                      value={JSON.stringify(nodeConfig.branches ?? [], null, 2)}
                      onChange={(e) => {
                        try {
                          updateNodeConfig('branches', JSON.parse(e.target.value));
                        } catch {}
                      }}
                    />
                    <p className="text-xs text-muted-foreground/60 mt-1">
                      {'[{"value":"AGENDAMENTO","target":"node_key"}, {"value":"__default__","target":"..."}]'}
                    </p>
                  </div>
                </>
              )}

              <Separator />
              <Button
                variant="destructive"
                size="sm"
                className="w-full"
                onClick={deleteSelectedNode}
                disabled={selectedNode.type === 'trigger'}
              >
                <Trash2 className="w-3 h-3 mr-1.5" /> {t('chatbotWorkflowEditor.sheet.deleteNode')}
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
