import { useRef, useEffect } from "react";
import { Icon, type IconName } from "./icons";
export function IconButton({
  name,
  title,
  onClick,
  active = false,
}: {
  name: IconName;
  title: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className={"icon-btn " + (active ? "active" : "")}
      aria-label={title}
      title={title}
      onClick={onClick}
    >
      <Icon name={name} fill={active && name === "heart"} />
    </button>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-labelledby="dialog-title"
    >
      <div className="dialog-inner">
        <div className="dialog-heading">
          <h2 id="dialog-title">{title}</h2>
          <IconButton name="close" title="Đóng" onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  );
}
