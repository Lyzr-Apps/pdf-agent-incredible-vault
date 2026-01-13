import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { KnowledgeBaseUpload } from '@/components/KnowledgeBaseUpload'
import { callAIAgent, type NormalizedAgentResponse } from '@/utils/aiAgent'
import { useRAGKnowledgeBase, type RAGDocument } from '@/utils/ragKnowledgeBase'
import {
  Search,
  Send,
  FileText,
  ChevronDown,
  ChevronUp,
  Plus,
  Loader2,
  Sparkles
} from 'lucide-react'
import { cn } from '@/lib/utils'

// Agent and RAG configuration
const AGENT_ID = "69669aa31f8ceefab631328b"
const RAG_ID = "69669a8d6fb72ada27eba13a"

// TypeScript interfaces from actual_test_response
interface Citation {
  text?: string
  source?: string
  page?: number
  [key: string]: any
}

interface Source {
  document?: string
  excerpt?: string
  page?: number
  relevance?: number
  [key: string]: any
}

interface AgentResult {
  answer: string
  sources: Source[]
  citations: Citation[]
  confidence: number
  related_topics: string[]
  follow_up_suggestions: string[]
}

interface AgentResponse {
  status: 'success' | 'error'
  result: AgentResult
  metadata?: {
    agent_name?: string
    timestamp?: string
    documents_searched?: number
  }
}

interface Message {
  id: string
  role: 'user' | 'agent'
  content: string
  response?: AgentResult
  timestamp: string
}

// Sub-components defined outside to prevent re-creation on each render
function DocumentSidebar({
  documents,
  loading,
  onAddClick
}: {
  documents: RAGDocument[] | null
  loading: boolean
  onAddClick: () => void
}) {
  return (
    <div className="w-80 border-r bg-gray-50 p-4 flex flex-col h-screen">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-[#1a365d]">Documents</h2>
        <Badge variant="secondary" className="bg-[#1a365d] text-white">
          {documents?.length || 0} indexed
        </Badge>
      </div>

      <Button
        onClick={onAddClick}
        className="w-full mb-4 bg-[#1a365d] hover:bg-[#2d4a7c]"
      >
        <Plus className="h-4 w-4 mr-2" />
        Add Documents
      </Button>

      <ScrollArea className="flex-1">
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-[#1a365d]" />
          </div>
        ) : documents && documents.length > 0 ? (
          <div className="space-y-2">
            {documents.map((doc) => (
              <Card key={doc.fileName} className="hover:shadow-md transition-shadow">
                <CardContent className="p-3">
                  <div className="flex items-start gap-2">
                    <FileText className="h-4 w-4 mt-0.5 text-[#1a365d] flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" title={doc.fileName}>
                        {doc.fileName}
                      </p>
                      {doc.documentCount && (
                        <p className="text-xs text-gray-500 mt-1">
                          {doc.documentCount} chunks
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-gray-500 text-sm">
            No documents yet. Upload PDFs to get started.
          </div>
        )}
      </ScrollArea>
    </div>
  )
}

function CitationChip({ citation, index }: { citation: Citation; index: number }) {
  return (
    <button
      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
      title={citation.text || citation.source}
    >
      <span>{citation.source || `Doc ${index + 1}`}</span>
      {citation.page && <span className="text-blue-600">, p.{citation.page}</span>}
    </button>
  )
}

function SourceCard({ source, index }: { source: Source; index: number }) {
  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2 mb-2">
          <p className="text-sm font-semibold text-[#1a365d]">
            {source.document || `Source ${index + 1}`}
          </p>
          {source.page && (
            <Badge variant="outline" className="text-xs">
              p.{source.page}
            </Badge>
          )}
        </div>
        {source.excerpt && (
          <p className="text-sm text-gray-700 italic border-l-2 border-blue-300 pl-3">
            "{source.excerpt}"
          </p>
        )}
        {source.relevance && (
          <div className="mt-2">
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full"
                  style={{ width: `${source.relevance * 100}%` }}
                />
              </div>
              <span className="text-xs text-gray-500">
                {Math.round(source.relevance * 100)}%
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function AgentMessage({ message }: { message: Message }) {
  const [isSourcesOpen, setIsSourcesOpen] = useState(false)
  const response = message.response

  if (!response) {
    return (
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[#1a365d] flex items-center justify-center">
          <Sparkles className="h-4 w-4 text-white" />
        </div>
        <Card className="flex-1 max-w-3xl">
          <CardContent className="p-4">
            <p className="text-gray-700">{message.content}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-3">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[#1a365d] flex items-center justify-center">
        <Sparkles className="h-4 w-4 text-white" />
      </div>
      <div className="flex-1 max-w-3xl space-y-3">
        <Card>
          <CardContent className="p-4">
            <div className="prose prose-sm max-w-none">
              <p className="text-gray-800 whitespace-pre-wrap">{response.answer}</p>
            </div>

            {/* Inline citations */}
            {response.citations && response.citations.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-4">
                {response.citations.map((citation, i) => (
                  <CitationChip key={i} citation={citation} index={i} />
                ))}
              </div>
            )}

            {/* Confidence indicator */}
            {response.confidence > 0 && (
              <div className="mt-4 pt-3 border-t">
                <div className="flex items-center gap-2 text-xs text-gray-600">
                  <span>Confidence:</span>
                  <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden max-w-[100px]">
                    <div
                      className="h-full bg-green-500 rounded-full transition-all"
                      style={{ width: `${response.confidence * 100}%` }}
                    />
                  </div>
                  <span className="font-medium">{Math.round(response.confidence * 100)}%</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Expandable Sources Section */}
        {response.sources && response.sources.length > 0 && (
          <Collapsible open={isSourcesOpen} onOpenChange={setIsSourcesOpen}>
            <CollapsibleTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-between text-[#1a365d] border-[#1a365d]/20 hover:bg-[#1a365d]/5"
              >
                <span className="flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  View Sources ({response.sources.length})
                </span>
                {isSourcesOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-2 space-y-2">
              {response.sources.map((source, i) => (
                <SourceCard key={i} source={source} index={i} />
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}

        {/* Related Topics */}
        {response.related_topics && response.related_topics.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <span className="text-xs text-gray-500">Related:</span>
            {response.related_topics.map((topic, i) => (
              <Badge key={i} variant="secondary" className="text-xs">
                {topic}
              </Badge>
            ))}
          </div>
        )}

        {/* Follow-up Suggestions */}
        {response.follow_up_suggestions && response.follow_up_suggestions.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-gray-500">Suggested follow-ups:</p>
            <div className="space-y-1">
              {response.follow_up_suggestions.map((suggestion, i) => (
                <Button
                  key={i}
                  variant="outline"
                  size="sm"
                  className="w-full justify-start text-left text-sm h-auto py-2 px-3 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300"
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function UserMessage({ message }: { message: Message }) {
  return (
    <div className="flex items-start gap-3 justify-end">
      <Card className="max-w-2xl bg-[#1a365d] text-white">
        <CardContent className="p-3">
          <p className="text-sm">{message.content}</p>
        </CardContent>
      </Card>
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center">
        <span className="text-xs font-semibold text-gray-700">U</span>
      </div>
    </div>
  )
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)
  const [sessionId] = useState(() => `session-${Date.now()}`)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const { documents, loading: docsLoading, fetchDocuments } = useRAGKnowledgeBase()

  // Load documents on mount
  useEffect(() => {
    fetchDocuments(RAG_ID)
  }, [])

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || loading) return

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: input.trim(),
      timestamp: new Date().toISOString()
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      const result = await callAIAgent(
        userMessage.content,
        AGENT_ID,
        { session_id: sessionId }
      )

      const agentMessage: Message = {
        id: `agent-${Date.now()}`,
        role: 'agent',
        content: result.response.result.answer || result.response.message || 'No response',
        response: result.response.result as AgentResult,
        timestamp: new Date().toISOString()
      }

      setMessages(prev => [...prev, agentMessage])
    } catch (error) {
      const errorMessage: Message = {
        id: `agent-${Date.now()}`,
        role: 'agent',
        content: 'Sorry, I encountered an error processing your request.',
        timestamp: new Date().toISOString()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setLoading(false)
    }
  }

  const handleUploadSuccess = () => {
    fetchDocuments(RAG_ID)
  }

  return (
    <div className="flex h-screen bg-white">
      {/* Left Sidebar - Document Management */}
      <DocumentSidebar
        documents={documents}
        loading={docsLoading}
        onAddClick={() => setIsUploadModalOpen(true)}
      />

      {/* Main Chat Interface */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="border-b bg-white px-6 py-4">
          <div className="flex items-center gap-2">
            <Search className="h-6 w-6 text-[#1a365d]" />
            <h1 className="text-2xl font-bold text-[#1a365d]">Knowledge Search</h1>
          </div>
          <p className="text-sm text-gray-600 mt-1">
            Ask anything about your documents
          </p>
        </div>

        {/* Messages Area */}
        <ScrollArea className="flex-1 px-6">
          <div className="max-w-4xl mx-auto py-6 space-y-6">
            {messages.length === 0 ? (
              <div className="text-center py-12">
                <Sparkles className="h-12 w-12 text-[#1a365d] mx-auto mb-4" />
                <h2 className="text-xl font-semibold text-gray-900 mb-2">
                  Start a conversation
                </h2>
                <p className="text-gray-600 mb-6">
                  Upload documents and ask questions to get AI-powered answers with citations
                </p>
                {(!documents || documents.length === 0) && (
                  <Button
                    onClick={() => setIsUploadModalOpen(true)}
                    className="bg-[#1a365d] hover:bg-[#2d4a7c]"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Upload Your First Document
                  </Button>
                )}
              </div>
            ) : (
              messages.map((message) => (
                <div key={message.id}>
                  {message.role === 'user' ? (
                    <UserMessage message={message} />
                  ) : (
                    <AgentMessage message={message} />
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[#1a365d] flex items-center justify-center">
                  <Loader2 className="h-4 w-4 text-white animate-spin" />
                </div>
                <Card className="flex-1 max-w-3xl">
                  <CardContent className="p-4">
                    <div className="flex items-center gap-2 text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm">Searching documents...</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="border-t bg-white px-6 py-4">
          <form onSubmit={handleSubmit} className="max-w-4xl mx-auto">
            <div className="flex gap-2">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask anything about your documents..."
                disabled={loading}
                className="flex-1 text-base h-12 border-gray-300 focus-visible:ring-[#1a365d]"
              />
              <Button
                type="submit"
                disabled={loading || !input.trim()}
                className="h-12 px-6 bg-[#1a365d] hover:bg-[#2d4a7c]"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              {documents && documents.length > 0
                ? `Searching across ${documents.length} document${documents.length !== 1 ? 's' : ''}`
                : 'Upload documents to start searching'
              }
            </p>
          </form>
        </div>
      </div>

      {/* Upload Modal */}
      <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Upload Documents</DialogTitle>
            <DialogDescription>
              Add PDF, DOCX, or TXT files to your knowledge base
            </DialogDescription>
          </DialogHeader>
          <KnowledgeBaseUpload
            ragId={RAG_ID}
            onUploadSuccess={handleUploadSuccess}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
