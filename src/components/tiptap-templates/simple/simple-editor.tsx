"use client"

import { useEffect, useRef, useState } from "react"
import { EditorContent, EditorContext, useEditor, Editor } from "@tiptap/react"
import { TextSelection } from "@tiptap/pm/state"
import { motion, LayoutGroup } from "motion/react"

// --- Tiptap Core Extensions ---
import { StarterKit } from "@tiptap/starter-kit"
import { TaskItem, TaskList } from "@tiptap/extension-list"
import { TextAlign } from "@tiptap/extension-text-align"
import { Typography } from "@tiptap/extension-typography"
import { Highlight } from "@tiptap/extension-highlight"
import { Subscript } from "@tiptap/extension-subscript"
import { Superscript } from "@tiptap/extension-superscript"
import { Selection } from "@tiptap/extensions"
import { FontFamily } from "@tiptap/extension-font-family"
import { Color } from "@tiptap/extension-color"
import { TextStyle } from "@tiptap/extension-text-style"
import { FontSize } from "@/components/tiptap-extension/font-size"
import { FontWeight } from "@/components/tiptap-extension/font-weight"
import { ImageNode } from "@/components/tiptap-node/image-node/image-node-extension"

// --- UI Primitives ---
import { Button } from "@/components/tiptap-ui-primitive/button"
import { Spacer } from "@/components/tiptap-ui-primitive/spacer"
import {
  Toolbar,
  ToolbarGroup,
  ToolbarSeparator,
} from "@/components/tiptap-ui-primitive/toolbar"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
} from "@/components/tiptap-ui-primitive/dropdown-menu"

// --- Tiptap Node ---
import { ImageUploadNode } from "@/components/tiptap-node/image-upload-node/image-upload-node-extension"
import { HorizontalRule } from "@/components/tiptap-node/horizontal-rule-node/horizontal-rule-node-extension"
import "@/components/tiptap-node/blockquote-node/blockquote-node.scss"
import "@/components/tiptap-node/code-block-node/code-block-node.scss"
import "@/components/tiptap-node/horizontal-rule-node/horizontal-rule-node.scss"
import "@/components/tiptap-node/list-node/list-node.scss"
import "@/components/tiptap-node/image-node/image-node.scss"
import "@/components/tiptap-node/heading-node/heading-node.scss"
import "@/components/tiptap-node/paragraph-node/paragraph-node.scss"

// --- Tiptap UI ---
import { HeadingDropdownMenu } from "@/components/tiptap-ui/heading-dropdown-menu"
import { ImageUploadButton, insertImage } from "@/components/tiptap-ui/image-upload-button"
import { ListDropdownMenu } from "@/components/tiptap-ui/list-dropdown-menu"
import { BlockquoteButton } from "@/components/tiptap-ui/blockquote-button"
import { CodeBlockButton } from "@/components/tiptap-ui/code-block-button"
import {
  ColorHighlightPopover,
  ColorHighlightPopoverContent,
  ColorHighlightPopoverButton,
} from "@/components/tiptap-ui/color-highlight-popover"
import {
  LinkPopover,
  LinkContent,
  LinkButton,
} from "@/components/tiptap-ui/link-popover"
import { MarkButton } from "@/components/tiptap-ui/mark-button"
import { TextAlignButton } from "@/components/tiptap-ui/text-align-button"
import { UndoRedoButton } from "@/components/tiptap-ui/undo-redo-button"

// --- Icons ---
import { ArrowLeftIcon } from "@/components/tiptap-icons/arrow-left-icon"
import { HighlighterIcon } from "@/components/tiptap-icons/highlighter-icon"
import { LinkIcon } from "@/components/tiptap-icons/link-icon"
import { ChevronDownIcon } from "@/components/tiptap-icons/chevron-down-icon"
import { 
  AlignLeft, 
  AlignCenter, 
  AlignRight, 
  AlignJustify,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading,
  List,
  ListOrdered,
  ListTodo,
  Ban,
  Bold,
  MoreHorizontal,
  Plus,
  Type,
  Image as ImageIcon,
  Quote,
  Minus,
  Check,
  Underline as UnderlineIcon,
  Strikethrough as StrikeIcon
} from "lucide-react"

// --- UI Primitives ---
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverAnchor,
} from "@/components/tiptap-ui-primitive/popover"

// --- Hooks ---
import { useIsBreakpoint } from "@/hooks/use-is-breakpoint"
import { useWindowSize } from "@/hooks/use-window-size"
import { useCursorVisibility } from "@/hooks/use-cursor-visibility"

// --- Components ---
import { ThemeToggle } from "@/components/tiptap-templates/simple/theme-toggle"

// --- Lib ---
import { handleImageUpload, MAX_FILE_SIZE } from "@/lib/tiptap-utils"

// --- Styles ---
import "@/components/tiptap-templates/simple/simple-editor.scss"

import content from "@/components/tiptap-templates/simple/data/content.json"

function applyFontWeight(editor: Editor, fontWeight: number, restoreFocus = false) {
  const weight = fontWeight.toString()
  const { empty, $from } = editor.state.selection
  
  let chain = editor.chain()
  if (restoreFocus) chain = chain.focus()
  
  if (empty) {
    // Apply to the whole line/block if nothing is selected
    const from = $from.start()
    const to = $from.end()
    chain = chain.setTextSelection({ from, to }).setMark('textStyle', { fontWeight: weight }).setTextSelection($from.pos)
  } else {
    // Apply to selection
    chain = chain.setMark('textStyle', { fontWeight: weight })
  }
  
  chain.run()
}

const CustomHighlight = Highlight.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      color: {
        default: null,
        parseHTML: element => element.style.backgroundColor || element.getAttribute('data-color'),
        renderHTML: attributes => {
          if (!attributes.color) {
            return {}
          }
          return {
            style: `--highlight-color: ${attributes.color}; background-color: ${attributes.color};`,
            'data-color': attributes.color,
          }
        },
      }
    }
  }
})

const MainToolbarContent = ({
  editor,
  onHighlighterClick,
  onLinkClick,
  isMobile,
}: {
  editor: Editor | null
  onHighlighterClick: () => void
  onLinkClick: () => void
  isMobile: boolean
}) => {
  const [headingOpen, setHeadingOpen] = useState(false)
  const [boldOpen, setBoldOpen] = useState(false)
  const [boldWeight, setBoldWeight] = useState<number>(700)

  const [listOpen, setListOpen] = useState(false)
  const [lastListType, setLastListType] = useState<'bulletList' | 'orderedList' | 'taskList'>('bulletList')

  const [alignOpen, setAlignOpen] = useState(false)
  const [lastAlign, setLastAlign] = useState<'left' | 'center' | 'right' | 'justify'>('center')

  const [colorOpen, setColorOpen] = useState(false)
  const [lastColor, setLastColor] = useState<string>('var(--tt-color-highlight-yellow)')
  const [isHighContrast, setIsHighContrast] = useState<boolean>(false)

  const [moreFormatOpen, setMoreFormatOpen] = useState(false)
  const [insertOpen, setInsertOpen] = useState(false)

  useEffect(() => {
    if (!editor) return

    const syncFontWeight = () => {
      const fontWeight = Number(editor.getAttributes('textStyle').fontWeight)
      if (!Number.isNaN(fontWeight) && fontWeight >= 300 && fontWeight <= 900) {
        setBoldWeight(fontWeight)
      }
    }

    syncFontWeight()
    editor.on('selectionUpdate', syncFontWeight)
    editor.on('transaction', syncFontWeight)

    return () => {
      editor.off('selectionUpdate', syncFontWeight)
      editor.off('transaction', syncFontWeight)
    }
  }, [editor])

  if (!editor) return null;

  const getHeadingLabel = () => {
    if (editor.isActive('heading', { level: 1 })) return 'Title'
    if (editor.isActive('heading', { level: 2 })) return 'Big'
    if (editor.isActive('heading', { level: 3 })) return 'Medium'
    if (editor.isActive('heading', { level: 4 })) return 'Extra Small'
    return 'Small'
  }

  // List Calculations
  const isBulletActive = editor.isActive('bulletList')
  const isOrderedActive = editor.isActive('orderedList')
  const isTaskActive = editor.isActive('taskList')
  const isAnyListActive = isBulletActive || isOrderedActive || isTaskActive
  const ListIcon = isOrderedActive ? ListOrdered
    : isTaskActive ? ListTodo
    : List

  const handleListLeftClick = () => {
    if (isAnyListActive) {
      if (isBulletActive) editor.chain().focus().toggleBulletList().run()
      if (isOrderedActive) editor.chain().focus().toggleOrderedList().run()
      if (isTaskActive) editor.chain().focus().toggleTaskList().run()
    } else {
      if (lastListType === 'bulletList') editor.chain().focus().toggleBulletList().run()
      if (lastListType === 'orderedList') editor.chain().focus().toggleOrderedList().run()
      if (lastListType === 'taskList') editor.chain().focus().toggleTaskList().run()
    }
  }

  // Alignment Calculations
  const isCenterAligned = editor.isActive({ textAlign: 'center' })
  const isRightAligned = editor.isActive({ textAlign: 'right' })
  const isJustifyAligned = editor.isActive({ textAlign: 'justify' })
  const isLeftAligned = editor.isActive({ textAlign: 'left' })
  const isAligned = isCenterAligned || isRightAligned || isJustifyAligned
  const AlignIcon = isCenterAligned ? AlignCenter
    : isRightAligned ? AlignRight
    : isJustifyAligned ? AlignJustify
    : AlignLeft

  const handleAlignLeftClick = () => {
    if (isAligned) {
      editor.chain().focus().unsetTextAlign().run()
    } else {
      editor.chain().focus().setTextAlign(lastAlign).run()
    }
  }

  // Highlight/Color Calculations
  const isHighlighted = editor.isActive('highlight')
  const handleColorLeftClick = () => {
    if (isHighlighted) {
      editor.chain().focus().unsetHighlight().run()
    } else {
      editor.chain().focus().setHighlight({ color: lastColor } as any).run()
    }
  }

  // Super-Intelligent UX: 100% Zero-Drag 1-Screen Mobile Toolbar
  if (isMobile) {
    return (
      <div className="flex items-center justify-between w-full px-1 py-0.5 select-none">
        {/* 1. History (Undo / Redo) */}
        <div className="flex items-center gap-0.5 shrink-0">
          <UndoRedoButton action="undo" />
          <UndoRedoButton action="redo" />
        </div>

        <div className="h-4 w-px bg-gray-200 dark:bg-white/15 shrink-0" />

        {/* 2. Text Hierarchy / Headings Dropdown (Compact H ⌵) */}
        <DropdownMenu open={headingOpen} onOpenChange={setHeadingOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="flex items-center justify-center gap-0.5 w-8 h-8 p-0 rounded-lg bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-slate-800 dark:text-neutral-200 transition-all active:scale-95 cursor-pointer shrink-0"
              title="Heading & Typography"
            >
              <span className="font-serif font-bold text-xs">H</span>
              <ChevronDownIcon className="w-2.5 h-2.5 opacity-50 shrink-0 -ml-0.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52 p-1.5 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-2xl border border-gray-200/80 dark:border-neutral-800 rounded-2xl shadow-2xl z-50">
            <div className="text-[9px] uppercase tracking-wider font-bold text-gray-400 dark:text-neutral-500 px-3 py-1.5">Heading Style</div>
            <DropdownMenuItem asChild>
              <Button
                variant="ghost"
                className="w-full justify-between text-xs font-bold py-2 px-3 rounded-xl cursor-pointer"
                data-active-state={editor.isActive('heading', { level: 1 }) ? "on" : "off"}
                onClick={() => { editor.chain().focus().toggleHeading({ level: 1 }).run(); setHeadingOpen(false); }}
              >
                <span>Title (Heading 1)</span>
                {editor.isActive('heading', { level: 1 }) && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button
                variant="ghost"
                className="w-full justify-between text-xs font-semibold py-2 px-3 rounded-xl cursor-pointer"
                data-active-state={editor.isActive('heading', { level: 2 }) ? "on" : "off"}
                onClick={() => { editor.chain().focus().toggleHeading({ level: 2 }).run(); setHeadingOpen(false); }}
              >
                <span>Big (Heading 2)</span>
                {editor.isActive('heading', { level: 2 }) && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button
                variant="ghost"
                className="w-full justify-between text-xs font-medium py-2 px-3 rounded-xl cursor-pointer"
                data-active-state={editor.isActive('heading', { level: 3 }) ? "on" : "off"}
                onClick={() => { editor.chain().focus().toggleHeading({ level: 3 }).run(); setHeadingOpen(false); }}
              >
                <span>Medium (Heading 3)</span>
                {editor.isActive('heading', { level: 3 }) && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button
                variant="ghost"
                className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer"
                data-active-state={(!editor.isActive('heading') || editor.isActive('paragraph')) ? "on" : "off"}
                onClick={() => { editor.chain().focus().setParagraph().run(); setHeadingOpen(false); }}
              >
                <span>Body Paragraph</span>
                {(!editor.isActive('heading') || editor.isActive('paragraph')) && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>

            <div className="h-px bg-gray-100 dark:bg-neutral-800 my-1.5 mx-1" />
            <div className="text-[9px] uppercase tracking-wider font-bold text-gray-400 dark:text-neutral-500 px-3 py-1.5">Font Family</div>
            <DropdownMenuItem asChild>
              <Button
                variant="ghost"
                className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer"
                data-active-state={!editor.getAttributes('textStyle').fontFamily ? "on" : "off"}
                onClick={() => { editor.chain().focus().unsetFontFamily().run(); setHeadingOpen(false); }}
              >
                <span>Inter (Sans)</span>
                {!editor.getAttributes('textStyle').fontFamily && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button
                variant="ghost"
                className="w-full justify-between text-xs py-2 px-3 font-serif rounded-xl cursor-pointer"
                data-active-state={editor.getAttributes('textStyle').fontFamily?.includes('Playfair') ? "on" : "off"}
                onClick={() => { editor.chain().focus().setFontFamily('Playfair Display, serif').run(); setHeadingOpen(false); }}
              >
                <span>Playfair (Serif)</span>
                {editor.getAttributes('textStyle').fontFamily?.includes('Playfair') && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="h-4 w-px bg-gray-200 dark:bg-white/15 shrink-0" />

        {/* 3. Core Inline Styling (Bold, Italic, Direct Highlight) */}
        <div className="flex items-center gap-0.5 shrink-0">
          <Button
            variant="ghost"
            className={`w-7.5 h-7.5 p-0 rounded-lg transition-all active:scale-90 cursor-pointer ${
              editor.isActive('bold')
                ? 'bg-black text-white dark:bg-white dark:text-black font-bold shadow-xs'
                : 'text-gray-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold"
          >
            <Bold className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            className={`w-7.5 h-7.5 p-0 rounded-lg transition-all active:scale-90 cursor-pointer ${
              editor.isActive('italic')
                ? 'bg-black text-white dark:bg-white dark:text-black font-bold shadow-xs'
                : 'text-gray-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic"
          >
            <span className="italic font-serif font-bold text-xs">I</span>
          </Button>
          <Button
            variant="ghost"
            className={`w-7.5 h-7.5 p-0 rounded-lg transition-all active:scale-90 cursor-pointer ${
              isHighlighted
                ? 'bg-amber-400/20 text-amber-600 dark:text-amber-300 ring-1 ring-amber-400/40'
                : 'text-gray-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            onClick={handleColorLeftClick}
            title="Highlight"
          >
            <HighlighterIcon className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="h-4 w-px bg-gray-200 dark:bg-white/15 shrink-0" />

        {/* 4. Direct 1-Tap List Toggle */}
        <Button
          variant="ghost"
          className={`w-7.5 h-7.5 p-0 rounded-lg transition-all active:scale-90 cursor-pointer shrink-0 ${
            isAnyListActive
              ? 'bg-black text-white dark:bg-white dark:text-black font-bold shadow-xs'
              : 'text-gray-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
          }`}
          onClick={handleListLeftClick}
          title="Bullet List"
        >
          <ListIcon className="w-3.5 h-3.5" />
        </Button>

        {/* 5. Dynamic Alignment Dropdown */}
        <DropdownMenu open={alignOpen} onOpenChange={setAlignOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className={`w-7.5 h-7.5 p-0 rounded-lg transition-all active:scale-90 cursor-pointer shrink-0 ${
                isAligned
                  ? 'bg-black/10 dark:bg-white/15 text-black dark:text-white font-semibold'
                  : 'text-gray-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              title="Text Alignment"
            >
              <AlignIcon className="w-3.5 h-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="w-44 p-1.5 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-2xl border border-gray-200/80 dark:border-neutral-800 rounded-2xl shadow-2xl z-50">
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer" onClick={() => { editor.chain().focus().setTextAlign('left').run(); setAlignOpen(false); }}>
                <span className="flex items-center gap-2.5"><AlignLeft className="w-3.5 h-3.5" /> Align Left</span>
                {isLeftAligned && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer" onClick={() => { editor.chain().focus().setTextAlign('center').run(); setAlignOpen(false); }}>
                <span className="flex items-center gap-2.5"><AlignCenter className="w-3.5 h-3.5" /> Align Center</span>
                {isCenterAligned && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer" onClick={() => { editor.chain().focus().setTextAlign('right').run(); setAlignOpen(false); }}>
                <span className="flex items-center gap-2.5"><AlignRight className="w-3.5 h-3.5" /> Align Right</span>
                {isRightAligned && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer" onClick={() => { editor.chain().focus().setTextAlign('justify').run(); setAlignOpen(false); }}>
                <span className="flex items-center gap-2.5"><AlignJustify className="w-3.5 h-3.5" /> Justify</span>
                {isJustifyAligned && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* 6. More Formats & Media Insert Dropdown */}
        <DropdownMenu open={moreFormatOpen} onOpenChange={setMoreFormatOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="w-7.5 h-7.5 p-0 rounded-lg bg-black dark:bg-white text-white dark:text-black hover:opacity-90 active:scale-90 flex items-center justify-center shadow-sm transition-all cursor-pointer shrink-0"
              title="More Options & Insert"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-2 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-2xl border border-gray-200/80 dark:border-neutral-800 rounded-2xl shadow-2xl z-50">
            <div className="text-[9px] uppercase tracking-wider font-bold text-gray-400 dark:text-neutral-500 px-3 py-1">Insert Blocks</div>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-start text-xs py-2 px-3 rounded-xl flex items-center gap-2.5 cursor-pointer" onClick={() => { insertImage(editor); setMoreFormatOpen(false); }}>
                <ImageIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> Insert Image
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-start text-xs py-2 px-3 rounded-xl flex items-center gap-2.5 cursor-pointer" onClick={() => { onLinkClick(); setMoreFormatOpen(false); }}>
                <LinkIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" /> Add Hyperlink
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-start text-xs py-2 px-3 rounded-xl flex items-center gap-2.5 cursor-pointer" onClick={() => { editor.chain().focus().toggleBlockquote().run(); setMoreFormatOpen(false); }}>
                <Quote className="w-3.5 h-3.5 text-purple-500 shrink-0" /> Quote Block
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-start text-xs py-2 px-3 rounded-xl flex items-center gap-2.5 cursor-pointer" onClick={() => { editor.chain().focus().setHorizontalRule().run(); setMoreFormatOpen(false); }}>
                <Minus className="w-3.5 h-3.5 text-gray-400 shrink-0" /> Divider Line
              </Button>
            </DropdownMenuItem>

            <div className="h-px bg-gray-100 dark:bg-neutral-800 my-1.5 mx-1" />
            <div className="text-[9px] uppercase tracking-wider font-bold text-gray-400 dark:text-neutral-500 px-3 py-1">Additional Styles</div>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer" data-active-state={editor.isActive('underline') ? "on" : "off"} onClick={() => { editor.chain().focus().toggleUnderline().run(); setMoreFormatOpen(false); }}>
                <span className="flex items-center gap-2.5"><UnderlineIcon className="w-3.5 h-3.5 shrink-0" /> Underline</span>
                {editor.isActive('underline') && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer" data-active-state={editor.isActive('strike') ? "on" : "off"} onClick={() => { editor.chain().focus().toggleStrike().run(); setMoreFormatOpen(false); }}>
                <span className="flex items-center gap-2.5"><StrikeIcon className="w-3.5 h-3.5 shrink-0" /> Strikethrough</span>
                {editor.isActive('strike') && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer" data-active-state={isOrderedActive ? "on" : "off"} onClick={() => { editor.chain().focus().toggleOrderedList().run(); setMoreFormatOpen(false); }}>
                <span className="flex items-center gap-2.5"><ListOrdered className="w-3.5 h-3.5 shrink-0" /> Numbered List</span>
                {isOrderedActive && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Button variant="ghost" className="w-full justify-between text-xs py-2 px-3 rounded-xl cursor-pointer" data-active-state={isTaskActive ? "on" : "off"} onClick={() => { editor.chain().focus().toggleTaskList().run(); setMoreFormatOpen(false); }}>
                <span className="flex items-center gap-2.5"><ListTodo className="w-3.5 h-3.5 shrink-0" /> Task Checklist</span>
                {isTaskActive && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-2" />}
              </Button>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  return (
    <>
      <ToolbarGroup>
        <UndoRedoButton action="undo" />
        <UndoRedoButton action="redo" />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        {/* Font Family Dropdown */}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" tooltip="Font Family" aria-label="Font Family" tabIndex={-1} className="w-[85px] justify-between text-[11px] px-1.5">
              <span className="truncate capitalize">{editor.getAttributes('textStyle').fontFamily || 'Sans'}</span>
              <ChevronDownIcon className="w-3 h-3 ml-0.5 opacity-50 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[140px]">
            <DropdownMenuGroup>
              {/* English Fonts */}
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start text-left text-xs py-1.5 px-3" onClick={() => editor.chain().focus().unsetFontFamily().run()}>
                  Inter (Professional)
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start text-left text-xs py-1.5 px-3" style={{ fontFamily: 'Montserrat, sans-serif' }} onClick={() => editor.chain().focus().setFontFamily('Montserrat, sans-serif').run()}>
                  Montserrat (Modern)
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start text-left text-xs py-1.5 px-3" style={{ fontFamily: 'Playfair Display, serif' }} onClick={() => editor.chain().focus().setFontFamily('Playfair Display, serif').run()}>
                  Playfair (Elegant)
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start text-left text-xs py-1.5 px-3" style={{ fontFamily: 'Georgia, serif' }} onClick={() => editor.chain().focus().setFontFamily('Georgia, serif').run()}>
                  Georgia (Classic)
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start text-left text-xs py-1.5 px-3" style={{ fontFamily: 'Dancing Script, cursive' }} onClick={() => editor.chain().focus().setFontFamily('Dancing Script, cursive').run()}>
                  Dancing Script (Calligraphy)
                </Button>
              </DropdownMenuItem>
              
              {/* Divider */}
              <div className="h-px bg-gray-200 dark:bg-white/10 my-1 mx-2" />

              {/* Hindi Fonts */}
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start text-left text-xs py-1.5 px-3" style={{ fontFamily: 'Noto Sans Devanagari, sans-serif' }} onClick={() => editor.chain().focus().setFontFamily('Noto Sans Devanagari, sans-serif').run()}>
                  देवनागरी (Professional)
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start text-left text-xs py-1.5 px-3" style={{ fontFamily: 'Tiro Devanagari Hindi, serif' }} onClick={() => editor.chain().focus().setFontFamily('Tiro Devanagari Hindi, serif').run()}>
                  देवनागरी (Classic)
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button variant="ghost" className="w-full justify-start text-left text-xs py-1.5 px-3" style={{ fontFamily: 'Yatra One, cursive' }} onClick={() => editor.chain().focus().setFontFamily('Yatra One, cursive').run()}>
                  देवनागरी (Display)
                </Button>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        {/* Heading/Size Dropdown */}
        <DropdownMenu open={headingOpen} onOpenChange={setHeadingOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              tooltip="Text Size"
              aria-label="Text Size"
              className="w-[80px] justify-between text-[11px] px-1.5"
            >
              <span className="truncate">{getHeadingLabel()}</span>
              <ChevronDownIcon className="w-3 h-3 ml-0.5 opacity-50 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[140px]">
            <DropdownMenuGroup>
              <DropdownMenuItem key="title" asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left text-xs py-1.5 px-3 font-bold"
                  data-active-state={editor.isActive('heading', { level: 1 }) ? "on" : "off"}
                  onClick={() => {
                    editor.chain().focus().toggleHeading({ level: 1 }).run()
                    setHeadingOpen(false)
                  }}
                >
                  Title
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem key="big" asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left text-xs py-1.5 px-3 font-semibold"
                  data-active-state={editor.isActive('heading', { level: 2 }) ? "on" : "off"}
                  onClick={() => {
                    editor.chain().focus().toggleHeading({ level: 2 }).run()
                    setHeadingOpen(false)
                  }}
                >
                  Big
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem key="medium" asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left text-xs py-1.5 px-3 font-medium"
                  data-active-state={editor.isActive('heading', { level: 3 }) ? "on" : "off"}
                  onClick={() => {
                    editor.chain().focus().toggleHeading({ level: 3 }).run()
                    setHeadingOpen(false)
                  }}
                >
                  Medium
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem key="small" asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left text-xs py-1.5 px-3"
                  data-active-state={(!editor.isActive('heading') || editor.isActive('paragraph')) ? "on" : "off"}
                  onClick={() => {
                    editor.chain().focus().setParagraph().run()
                    setHeadingOpen(false)
                  }}
                >
                  Small
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem key="extrasmall" asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left text-[11px] py-1.5 px-3 text-gray-500"
                  data-active-state={editor.isActive('heading', { level: 4 }) ? "on" : "off"}
                  onClick={() => {
                    editor.chain().focus().toggleHeading({ level: 4 }).run()
                    setHeadingOpen(false)
                  }}
                >
                  Extra Small
                </Button>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* List Dropdown (Click to toggle bullet list, Right-click to choose type) */}
        <DropdownMenu open={listOpen} onOpenChange={setListOpen}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              tooltip="List (Right-click to select type)"
              aria-label="Lists"
              data-active-state={isAnyListActive ? "on" : "off"}
              onPointerDown={(e) => {
                if (e.button === 0) e.preventDefault()
              }}
              onClick={handleListLeftClick}
              onContextMenu={(e) => {
                e.preventDefault()
                setListOpen(true)
              }}
            >
              <ListIcon className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[140px]">
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left text-xs py-1.5 px-3"
                  data-active-state={isBulletActive ? "on" : "off"}
                  onClick={() => {
                    setLastListType('bulletList')
                    editor.chain().focus().toggleBulletList().run()
                    setListOpen(false)
                  }}
                >
                  <List className="w-4 h-4 mr-2" /> Bullet List
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left text-xs py-1.5 px-3"
                  data-active-state={isOrderedActive ? "on" : "off"}
                  onClick={() => {
                    setLastListType('orderedList')
                    editor.chain().focus().toggleOrderedList().run()
                    setListOpen(false)
                  }}
                >
                  <ListOrdered className="w-4 h-4 mr-2" /> Ordered List
                </Button>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Button
                  variant="ghost"
                  className="w-full justify-start text-left text-xs py-1.5 px-3"
                  data-active-state={isTaskActive ? "on" : "off"}
                  onClick={() => {
                    setLastListType('taskList')
                    editor.chain().focus().toggleTaskList().run()
                    setListOpen(false)
                  }}
                >
                  <ListTodo className="w-4 h-4 mr-2" /> Task List
                </Button>
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <BlockquoteButton />
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        {/* Bold Button (Left-click toggles bold, Right-click for custom weight) */}
        <Popover open={boldOpen} onOpenChange={setBoldOpen}>
          <PopoverAnchor asChild>
            <Button
              variant="ghost"
              tooltip="Bold (Right-click for thickness)"
              aria-label="Bold text"
              data-active-state={editor.isActive('bold') ? "on" : "off"}
              onClick={() => {
                editor.chain().focus().toggleBold().run()
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                setBoldOpen(true)
              }}
            >
              <Bold className="w-4 h-4" />
            </Button>
          </PopoverAnchor>
          <PopoverContent 
            className="p-3 bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-xl shadow-lg z-50 min-w-[200px]"
            onInteractOutside={(e) => {
              // Prevent closing if interacting with the editor
              if ((e.target as Element).closest('.ProseMirror')) {
                e.preventDefault()
              }
            }}
          >
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Thickness</span>
                <span className="text-[10px] font-mono bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-300">
                  {boldWeight}
                </span>
              </div>
              <input 
                type="range" 
                min="300" 
                max="900" 
                step="100"
                value={boldWeight}
                onInput={(e) => {
                  const val = Number(e.currentTarget.value)
                  setBoldWeight(val)
                  applyFontWeight(editor, val, false)
                }}
                style={{
                  background: `linear-gradient(90deg, currentColor ${((boldWeight - 300) / 600) * 100}%, rgba(148, 163, 184, 0.35) ${((boldWeight - 300) / 600) * 100}%)`,
                }}
                className="editor-weight-slider w-full h-1.5 rounded-full appearance-none cursor-pointer focus:outline-none transition-all duration-150 ease-out text-slate-900 dark:text-white"
              />
              <div className="flex justify-between text-[9px] text-slate-400 font-medium tracking-widest mt-1 uppercase">
                <span>Light</span>
                <span>Normal</span>
                <span>Black</span>
              </div>
            </div>
          </PopoverContent>
        </Popover>
        <MarkButton type="italic" />
        <MarkButton type="strike" />
        <MarkButton type="underline" />
        
        {/* Highlight/Color Dropdown (Click to toggle highlight, Right-click to choose color) */}
        {!isMobile ? (
          <Popover open={colorOpen} onOpenChange={setColorOpen}>
            <PopoverAnchor asChild>
              <Button
                variant="ghost"
                tooltip="Highlight (Right-click to select color & thickness)"
                aria-label="Highlight color"
                data-active-state={isHighlighted ? "on" : "off"}
                onClick={handleColorLeftClick}
                onContextMenu={(e) => {
                  e.preventDefault()
                  setColorOpen(true)
                }}
              >
                <HighlighterIcon className="tiptap-button-icon" />
              </Button>
            </PopoverAnchor>
            <PopoverContent className="p-3 bg-white dark:bg-slate-950 border border-gray-200 dark:border-white/10 rounded-xl shadow-lg z-50 min-w-[220px]">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-700 dark:text-gray-300">Highlight Color</span>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input 
                      type="checkbox" 
                      className="accent-black dark:accent-white cursor-pointer"
                      checked={isHighContrast} 
                      onChange={(e) => setIsHighContrast(e.target.checked)} 
                    />
                    <span className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">High Contrast</span>
                  </label>
                </div>
                
                <div className="flex items-center gap-2">
                  {[
                    { name: 'yellow', value: isHighContrast ? '#ffff00' : 'var(--tt-color-highlight-yellow)' },
                    { name: 'green', value: isHighContrast ? '#00ff00' : 'var(--tt-color-highlight-green)' },
                    { name: 'blue', value: isHighContrast ? '#0000ff' : 'var(--tt-color-highlight-blue)' },
                    { name: 'purple', value: isHighContrast ? '#ff00ff' : 'var(--tt-color-highlight-purple)' },
                    { name: 'red', value: isHighContrast ? '#ff0000' : 'var(--tt-color-highlight-red)' },
                  ].map((color) => (
                    <button
                      key={color.value}
                      className="w-6 h-6 rounded-full border border-black/10 dark:border-white/10 transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                      style={{ backgroundColor: color.value }}
                      onClick={() => {
                        setLastColor(color.value)
                        editor.chain().focus().setHighlight({ color: color.value } as any).run()
                        setColorOpen(false)
                      }}
                      title={color.name}
                    />
                  ))}
                  <div className="w-px h-6 bg-gray-200 dark:bg-white/10 mx-1" />
                  <Button
                    variant="ghost"
                    className="p-1 h-6 w-6 flex items-center justify-center"
                    onClick={() => {
                      editor.chain().focus().unsetHighlight().run()
                      setColorOpen(false)
                    }}
                    title="Remove Highlight"
                  >
                    <Ban className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        ) : (
          <ColorHighlightPopoverButton onClick={onHighlighterClick} />
        )}
        {!isMobile ? <LinkPopover /> : <LinkButton onClick={onLinkClick} />}
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup className="relative flex items-center bg-gray-100/50 dark:bg-white/5 p-0.5 rounded-xl border border-gray-200/50 dark:border-white/5">
        <LayoutGroup id="alignment-group">
          {[
            { id: 'left', icon: AlignLeft, label: "Align Left", active: isLeftAligned },
            { id: 'center', icon: AlignCenter, label: "Align Center", active: isCenterAligned },
            { id: 'right', icon: AlignRight, label: "Align Right", active: isRightAligned },
            { id: 'justify', icon: AlignJustify, label: "Justify", active: isJustifyAligned },
          ].map((item) => (
            <div key={item.id} className="relative">
              {item.active && (
                <motion.div
                  layoutId="active-alignment-pill"
                  className="absolute inset-0 bg-white dark:bg-white/10 rounded-[0.6rem] shadow-sm z-0"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
              <Button
                variant="ghost"
                tooltip={item.label}
                aria-label={item.label}
                data-active-state={item.active ? "on" : "off"}
                onClick={() => editor.chain().focus().setTextAlign(item.id).run()}
                className="relative z-10 bg-transparent hover:bg-transparent data-[active-state=on]:bg-transparent"
              >
                <item.icon className="w-4 h-4 relative z-10" />
              </Button>
            </div>
          ))}
        </LayoutGroup>
      </ToolbarGroup>

      <ToolbarSeparator />

      <ToolbarGroup>
        <ImageUploadButton />
      </ToolbarGroup>
    </>
  )
}

const MobileToolbarContent = ({
  type,
  onBack,
}: {
  type: "highlighter" | "link"
  onBack: () => void
}) => (
  <>
    <ToolbarGroup>
      <Button variant="ghost" onClick={onBack}>
        <ArrowLeftIcon className="tiptap-button-icon" />
        {type === "highlighter" ? (
          <HighlighterIcon className="tiptap-button-icon" />
        ) : (
          <LinkIcon className="tiptap-button-icon" />
        )}
      </Button>
    </ToolbarGroup>

    <ToolbarSeparator />

    {type === "highlighter" ? (
      <ColorHighlightPopoverContent />
    ) : (
      <LinkContent />
    )}
  </>
)

export interface SimpleEditorProps {
  initialContent?: any
  onAutoSave?: (content: any) => Promise<void>
  onSaveStatusChange?: (status: string) => void
  status?: string
  editorStyle?: 'broadsheet' | 'minimal' | 'scholar'
  onChange?: (content: any) => void
}

export function SimpleEditor({ 
  initialContent, 
  onAutoSave, 
  onSaveStatusChange, 
  status = 'DRAFT',
  editorStyle = 'scholar',
  onChange
}: SimpleEditorProps) {
  const isMobile = useIsBreakpoint()
  const { height } = useWindowSize()
  const [mobileView, setMobileView] = useState<"main" | "highlighter" | "link">(
    "main"
  )
  const toolbarRef = useRef<HTMLDivElement>(null)
  const firstDirtyAt = useRef<number | null>(null)
  const [revision, setRevision] = useState(0)
  const [savedRevision, setSavedRevision] = useState(0)
  const latestRevision = useRef(0)
  const callbacks = useRef({ onAutoSave, onSaveStatusChange })
  useEffect(() => { callbacks.current = { onAutoSave, onSaveStatusChange } }, [onAutoSave, onSaveStatusChange])

  const isEditable = status === 'DRAFT' || status === 'REJECTED'

  const editor = useEditor({
    editable: isEditable,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        autocomplete: "off",
        autocorrect: "off",
        autocapitalize: "off",
        "aria-label": "Main content area, start typing to enter text.",
        class: "simple-editor",
      },
    },
    extensions: [
      StarterKit.configure({
        horizontalRule: false,
        link: {
          openOnClick: false,
          enableClickSelection: true,
        },
      }),
      HorizontalRule,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      CustomHighlight.configure({ multicolor: true }),
      ImageNode.configure({ inline: false, allowBase64: true, HTMLAttributes: { class: 'cursor-move' } }),
      Typography,
      Superscript,
      Subscript,
      Selection,
      ImageUploadNode.configure({
        accept: "image/*",
        maxSize: 2 * 1024 * 1024, // 2MB limit to prevent Base64 from exceeding API payload size limits
        limit: 3,
        upload: handleImageUpload,
      }),
      TextStyle,
      FontFamily,
      Color,
      FontSize,
      FontWeight,
    ],
    content: initialContent || content,
    onUpdate({ editor }) {
      setRevision(++latestRevision.current)
      firstDirtyAt.current ??= Date.now()
      if (onSaveStatusChange) onSaveStatusChange("Unsaved changes...")
      if (onChange) onChange(editor.getJSON())
    }
  })

  // Stop a pending timer after a manual save of the current document.
  useEffect(() => {
    if (!editor || !latestRevision.current || !initialContent) return
    if (JSON.stringify(initialContent) === JSON.stringify(editor.getJSON())) {
      setSavedRevision(latestRevision.current)
      firstDirtyAt.current = null
      callbacks.current.onSaveStatusChange?.("Saved")
    }
  }, [initialContent, editor])

  // Save after five idle seconds or fifteen seconds of continuous typing.
  useEffect(() => {
    if (revision === savedRevision || !editor) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener("beforeunload", warn)
    const elapsed = Date.now() - (firstDirtyAt.current ?? Date.now())
    const timer = setTimeout(async () => {
      const { onAutoSave, onSaveStatusChange } = callbacks.current
      if (!onAutoSave) return
      firstDirtyAt.current = null
      onSaveStatusChange?.("Saving...")
      try {
        await onAutoSave(editor.getJSON())
        if (latestRevision.current !== revision) return
        setSavedRevision(revision)
        onSaveStatusChange?.("Saved")
      } catch (error) {
        if (latestRevision.current !== revision) return
        console.error("Auto save error:", error)
        onSaveStatusChange?.("Failed to save")
      }
    }, Math.max(0, Math.min(5000, 15000 - elapsed)))
    return () => {
      clearTimeout(timer)
      window.removeEventListener("beforeunload", warn)
    }
  }, [revision, savedRevision, editor])

  const rect = useCursorVisibility({
    editor,
    overlayHeight: toolbarRef.current?.getBoundingClientRect().height ?? 0,
  })

  useEffect(() => {
    if (!isMobile && mobileView !== "main") {
      setMobileView("main")
    }
  }, [isMobile, mobileView])

  return (
    <div className={`simple-editor-wrapper theme-${editorStyle}`}>
      <EditorContext.Provider value={{ editor }}>
        {isEditable && (
          <Toolbar
            ref={toolbarRef}
            variant={isMobile ? "fixed" : "floating"}
          >
            {mobileView === "main" ? (
              <MainToolbarContent
                editor={editor}
                onHighlighterClick={() => setMobileView("highlighter")}
                onLinkClick={() => setMobileView("link")}
                isMobile={isMobile}
              />
            ) : (
              <MobileToolbarContent
                type={mobileView === "highlighter" ? "highlighter" : "link"}
                onBack={() => setMobileView("main")}
              />
            )}
          </Toolbar>
        )}

        <EditorContent
          editor={editor}
          role="presentation"
          className="simple-editor-content"
        />
      </EditorContext.Provider>
    </div>
  )
}


