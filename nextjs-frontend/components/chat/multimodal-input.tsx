'use client';

import cx from 'classnames';
import { AnimatePresence, motion } from 'framer-motion';
import { useSearchParams } from 'next/navigation';
import type React from 'react';
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { toast } from 'sonner';
import { useLocalStorage, useWindowSize } from 'usehooks-ts';

import { useDictation } from '@/hooks/use-dictation';
import { useKeyboardVisibility } from '@/hooks/use-keyboard-visibility';
import { LANDING_CHAT_DRAFT_KEY, requiresPrivateNote } from '@/lib/privacy/private-note';
import { getChatUrl } from '@/lib/utils';
import { GhostIcon } from '../icons';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog';
import { Textarea } from '../ui/textarea';
import { AgentStatus } from './agent-status';
import { describeStep, type StepPart } from './step-labels';
import {
  DictationButton,
  SendButton,
  StopButton,
} from './input-action-buttons';
import type { SearchMessage } from './message-search';
import { ModelSelector } from './model-selector';
import { PrivateNote } from './private-note';
import { SourcesSelector } from './sources-selector';
import {
  DictationBar,
  useMicrophone,
  useVoiceLanguage,
} from './voice-dictation';
import type { VisibilityType } from './visibility-selector';

type Message = SearchMessage;

export interface MultimodalInputProps {
  chatId: string;
  input: string;
  setInput: Dispatch<SetStateAction<string>>;
  status: 'ready' | 'submitted' | 'processing';
  stop: () => void;
  messages: Message[];
  setMessages: Dispatch<SetStateAction<Message[]>>;
  sendMessage: (message: any) => void;
  className?: string;
  isFullSize: boolean;
  selectedVisibilityType?: VisibilityType;
  placeholder?: string;
  selectedModelId?: string;
  onChatIdChange?: (chatId: string) => void;
}

function PureMultimodalInput({
  chatId,
  input,
  setInput,
  status,
  stop,
  messages,
  setMessages,
  sendMessage,
  className,
  isFullSize,
  selectedVisibilityType,
  placeholder,
  selectedModelId,
  onChatIdChange,
}: MultimodalInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { width } = useWindowSize();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('project');
  const isLandingDraft = chatId === 'new' && !searchParams.has('query');
  const [privateNoteOpen, setPrivateNoteOpen] = useState(false);
  const [privateNoteDraft, setPrivateNoteDraft] = useState('');

  const [localStorageInput, setLocalStorageInput] = useLocalStorage(
    'input',
    '',
  );

  const isLoading = status === 'submitted' || status === 'processing';

  const { isKeyboardVisible, scrollInputIntoView } = useKeyboardVisibility();

  // Textarea height management
  const adjustHeight = useCallback(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight + 2}px`;
    }
  }, []);

  // Dictated text is appended to whatever is already typed.
  // Text set from outside (starter cards, dictation, a restored draft) resizes too.
  useEffect(() => {
    adjustHeight();
  }, [input, adjustHeight]);

  const [voiceLanguage] = useVoiceLanguage();
  const [microphone] = useMicrophone();
  const dictation = useDictation(
    (transcript) => {
      setInput((current) =>
        current ? `${current} ${transcript}` : transcript,
      );
      requestAnimationFrame(() => {
        adjustHeight();
        textareaRef.current?.focus();
      });
    },
    voiceLanguage,
    microphone,
  );
  const dictating = dictation.state !== 'idle';

  const resetHeight = useCallback(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, []);

  // Restore a saved draft once, on mount. Re-running this on every
  // localStorage write made fast typing loop between input and storage.
  const draftRestored = useRef(false);
  useEffect(() => {
    if (draftRestored.current || !textareaRef.current) return;
    draftRestored.current = true;
    let landingDraft: string | null = null;
    if (isLandingDraft) {
      try {
        landingDraft = sessionStorage.getItem(LANDING_CHAT_DRAFT_KEY);
        sessionStorage.removeItem(LANDING_CHAT_DRAFT_KEY);
      } catch {
        // Continue with the regular composer when session storage is disabled.
      }
    }
    const finalValue = textareaRef.current.value || landingDraft || localStorageInput || '';
    setInput(finalValue);
    adjustHeight();
  }, [adjustHeight, isLandingDraft, localStorageInput, setInput]);

  useEffect(() => {
    if (isKeyboardVisible && textareaRef.current) {
      scrollInputIntoView(textareaRef.current);
    }
  }, [isKeyboardVisible, scrollInputIntoView]);

  // Persist input to localStorage
  // Saved once typing pauses, so each keystroke does not also write storage.
  useEffect(() => {
    const timer = setTimeout(() => {
      setLocalStorageInput(requiresPrivateNote(input) ? '' : input);
    }, 300);
    return () => clearTimeout(timer);
  }, [input, setLocalStorageInput]);

  // Input handler
  const handleInput = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInput(event.target.value);
      adjustHeight();
    },
    [setInput, adjustHeight],
  );

  // Form submission
  const submitForm = useCallback((preparedPrompt?: string) => {
    if (preparedPrompt === undefined && requiresPrivateNote(input)) {
      setPrivateNoteDraft(input);
      setPrivateNoteOpen(true);
      setLocalStorageInput('');
      setInput('');
      resetHeight();
      return;
    }

    let targetChatId = chatId;

    if (chatId === 'new') {
      const newId = crypto.randomUUID();
      targetChatId = newId;
      onChatIdChange?.(newId);
    }

    window.history.replaceState({}, '', getChatUrl(targetChatId, projectId));

    sendMessage({
      role: 'user',
      parts: [{ type: 'text' as const, text: preparedPrompt ?? input }],
    });

    if (preparedPrompt === undefined) {
      setLocalStorageInput('');
      resetHeight();
      setInput('');
    }

    if (width && width > 768) {
      textareaRef.current?.focus();
    }
  }, [
    chatId,
    input,
    onChatIdChange,
    projectId,
    resetHeight,
    setInput,
    setLocalStorageInput,
    width,
    sendMessage,
  ]);

  function sendPrivateNotePrompt(prompt: string) {
    if (status !== 'ready' || dictating) return;
    setPrivateNoteOpen(false);
    setPrivateNoteDraft('');
    submitForm(prompt);
  }

  // The running tool step, described in the same words as the timeline.
  const lastMessage = messages[messages.length - 1] as
    { role: string; parts?: StepPart[] } | undefined;
  const activeStep =
    lastMessage?.role === 'assistant'
      ? lastMessage.parts?.findLast(
          (part) =>
            part.type.startsWith('tool-') &&
            (part.state === 'input-streaming' ||
              part.state === 'input-available'),
        )
      : undefined;

  return (
    <div
      className={cx(
        'relative w-full flex flex-col items-center gap-4',
        isFullSize ? 'h-full' : 'max-w-4xl mx-auto',
      )}
    >
      {/* Agent Status Indicator */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute -top-12 left-0 right-0 flex justify-center z-20 pointer-events-none"
          >
            <AgentStatus
              isActive={isLoading}
              currentAction={activeStep ? describeStep(activeStep) : undefined}
              model={selectedModelId}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Input Pill */}
      <div
        className={cx(
          'relative flex flex-col w-full transition-all duration-300 ease-in-out',
          'rounded-[32px] border shadow-sm group backdrop-blur-md',
          selectedVisibilityType === 'private'
            ? 'border-purple-500/40 bg-purple-100 focus-within:ring-2 focus-within:ring-purple-500/25 dark:bg-[#251840]'
            : 'border-zinc-200/80 bg-background/50 dark:border-zinc-800/80 focus-within:border-primary/40 focus-within:ring-4 focus-within:ring-primary/5',
        )}
      >
        <div className="w-full pb-12">
          {dictating && (
            <DictationBar
              state={dictation.state}
              startedAt={dictation.startedAt}
              stream={dictation.stream}
              onCancel={dictation.cancel}
              onStop={dictation.stop}
            />
          )}
          <Textarea
            data-testid="multimodal-input"
            ref={textareaRef}
            placeholder={
              placeholder || 'Ask a research question or describe an analysis…'
            }
            value={input}
            onChange={handleInput}
            className={cx(
              'w-full min-h-[44px] max-h-[450px] resize-none bg-transparent border-0 shadow-none',
              'focus-visible:ring-0 focus-visible:ring-offset-0 py-3.5 px-5',
              dictating && 'hidden',
              'text-base md:text-[15px] leading-[1.6] placeholder:text-muted-foreground',
              'font-normal transition-all',
              className,
            )}
            rows={1}
            autoFocus
            suppressHydrationWarning
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                if (status !== 'ready') {
                  toast.error(
                    'Please wait for the model to finish its response!',
                  );
                } else {
                  submitForm();
                }
              }
            }}
          />
        </div>

        {/* Bottom-anchored action buttons */}
        <div className="absolute left-2.5 bottom-2.5 flex items-center gap-0.5">
          <DictationButton
            state={dictation.state}
            onStart={dictation.start}
            onStop={dictation.stop}
            disabled={isLoading}
          />
        </div>

        <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
          <div className="flex items-center gap-1.5">
            <SourcesSelector />
            {selectedModelId && (
              <div className="hidden sm:block">
                <ModelSelector
                  selectedModelId={selectedModelId}
                  triggerType="pill"
                />
              </div>
            )}
          </div>

          {isLoading ? (
            <StopButton stop={stop} setMessages={setMessages} />
          ) : (
            <SendButton input={input} submitForm={submitForm} />
          )}
        </div>
      </div>

      <div className="-mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span>Use public research text in chat.</span>
        <Dialog open={privateNoteOpen} onOpenChange={(open) => {
          setPrivateNoteOpen(open);
          if (!open) setPrivateNoteDraft('');
        }}>
          <DialogTrigger asChild>
            <Button type="button" size="sm" variant="outline" disabled={isLoading || dictating}>
              Private note
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl sm:max-w-xl">
            <div className="space-y-1">
              <DialogTitle>Private note</DialogTitle>
              <DialogDescription>
                {privateNoteDraft
                  ? 'Attma found a possible identifier and moved your draft here without sending it.'
                  : 'Look up public phenotype terms without sending the original note.'}
              </DialogDescription>
            </div>
            {privateNoteOpen && <PrivateNote initialNote={privateNoteDraft} onSend={sendPrivateNotePrompt} />}
          </DialogContent>
        </Dialog>
      </div>

      {/* Private caption under the composer, as in Grok: ghost plus one short line, only while Private is on. */}
      {selectedVisibilityType === 'private' && (
        <p className="-mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <GhostIcon className="size-3.5 shrink-0 text-purple-500" />
          This chat is private. Only you can open it.
        </p>
      )}
    </div>
  );
}

export const MultimodalInput = memo(
  PureMultimodalInput,
  (prevProps, nextProps) => {
    if (prevProps.input !== nextProps.input) return false;
    if (prevProps.status !== nextProps.status) return false;
    if (prevProps.selectedModelId !== nextProps.selectedModelId) return false;
    if (prevProps.chatId !== nextProps.chatId) return false;
    // Private can be switched mid-chat, and the composer's colour and caption follow it.
    if (prevProps.selectedVisibilityType !== nextProps.selectedVisibilityType)
      return false;
    return true;
  },
);
