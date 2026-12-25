"use client";

import { Modal, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import { NODE_TYPES } from "./graphNodes";

const MEANING = {
  document: "A file, page or article you can open",
  topic: "What documents are about",
  expert: "Someone who knows a topic",
  decision: "A reviewed decision found in a document",
  department: "Who a document belongs to",
  project: "A project a document belongs to",
  lesson: "A published lesson",
  entity: "A name found in a document, such as a system or a person",
};
const heading = "text-overline uppercase text-(--overline)";

function Line({ className, children }) {
  return (
    <li className="flex items-center gap-3">
      <span className={cn("w-9 shrink-0 border-t-2", className)} aria-hidden />
      <span>{children}</span>
    </li>
  );
}

export default function GraphHelpModal({ isOpen, onClose }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <ModalHeader><ModalTitle>How the knowledge graph works</ModalTitle></ModalHeader>
      <ModalContent className="space-y-5 text-sm text-gray-600 dark:text-gray-300">
        <p id="modal-description">
          The graph is drawn from what KMS already stores. It only includes documents you can open, and what comes from them. No AI is called, so generating it costs nothing.
        </p>
        <div className="space-y-2.5">
          <h3 className={heading}>What the shapes are</h3>
          <ul className="space-y-2">
            {Object.entries(NODE_TYPES).map(([type, { label, icon: Icon, color }]) => (
              <li key={type} className="flex items-start gap-3">
                <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", color)} aria-hidden />
                <span><span className="font-medium text-gray-900 dark:text-gray-100">{label}:</span> {MEANING[type]}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-2.5">
          <h3 className={heading}>What the lines mean</h3>
          <ul className="space-y-2">
            <Line className="border-gray-400">Connected. Select a node to see why</Line>
            <Line className="border-dashed border-gray-400">A project link KMS suggests that nobody has confirmed yet</Line>
            <Line className="border-red-600 dark:border-red-400">Two documents may contradict each other</Line>
          </ul>
        </div>
        <div className="space-y-2.5">
          <h3 className={heading}>Finding your way</h3>
          <ul className="list-disc space-y-1.5 pl-4">
            <li>Select a node to see its connections. Nothing opens until you choose to open it.</li>
            <li>“Explore from here” draws only what is within two steps of the node.</li>
            <li>Drag to move around, and use + and − to zoom.</li>
            <li>Select a type above the map to hide or show it. Mentions start hidden.</li>
            <li>A large graph shows its best connected nodes. Choose a department to see more of one area.</li>
          </ul>
        </div>
      </ModalContent>
    </Modal>
  );
}
