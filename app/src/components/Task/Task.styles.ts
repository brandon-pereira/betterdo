import { styled } from "@linaria/react";

import { theme } from "../../theme";

import _Loader from "@components/Loader";

export const Loader = styled(_Loader)`
  margin: 0.9rem 1.3rem 1rem;
`;

// Pads the checkbox's tap target out to the row's edge and height, so a near miss toggles instead of opening the task.
export const CheckboxHitArea = styled.label`
  align-self: stretch;
  display: flex;
  align-items: center;
  flex-shrink: 0;
  padding: 0.8rem 1rem 0.8rem 1.3rem;
  border-radius: 50px 0 0 50px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  /* Touches here drag the task rather than scroll the list */
  &[data-drag-handle="true"] {
    touch-action: none;
  }
`;

export const Checkbox = styled.input`
  margin: 0;
  height: 2rem;
  width: 2rem;
  border-radius: 50%;
  display: inline-block;
  appearance: none;
  background: ${theme.colors.task.checkbox.background};
  box-shadow: ${theme.colors.task.checkbox.boxShadow};
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  outline: none;
  cursor: pointer;
  flex-shrink: 0;
  &:before {
    content: "";
    border-radius: 50%;
    height: 1rem;
    width: 1rem;
    background: ${theme.colors.task.checkboxDot.background};
    display: block;
    transform: scale(0);
    transition: transform 0.2s;
  }
  &:checked:before {
    transform: scale(1);
  }
  &:focus-visible {
    box-shadow:
      0 0 0 2px ${theme.colors.general.blue},
      inset 0 0 0 1px rgba(0, 0, 0, 0.2);
  }
`;

export const HighPriorityFlag = styled.div`
  align-self: flex-start;
  height: 2rem;
  width: 1.6rem;
  background: linear-gradient(#e21d1d, #c11010);
  margin: -1px 1.3rem 0 0;
  position: relative;
  filter: drop-shadow(1px 1px #840000);
  &:before,
  &:after {
    content: "";
    position: absolute;
    top: calc(100% - 1px);
    left: 0;
    width: 0;
    height: 0;
    border-style: solid;
    border-width: 0.8rem 0.8rem 0 0;
    border-color: #c11010 transparent transparent transparent;
  }
  &:after {
    left: auto;
    right: 0;
    border-width: 0 0.8rem 0.8rem 0;
    border-color: transparent #c11010 transparent transparent;
  }
`;

export const Container = styled.button`
  display: block;
  border: none;
  font: inherit;
  box-sizing: border-box;
  padding: 0;
  background: ${theme.colors.task.background};
  color: ${theme.colors.task.color};
  box-shadow: ${theme.colors.task.boxShadow};
  margin: 0 0 0.5rem 0;
  border-radius: 50px;
  width: 100%;
  text-align: left;
  outline: none;
  display: flex;
  align-items: center;
  flex-shrink: 0;
  z-index: 0;
  position: relative;
  /* On touch, long pressing starts a drag, not text selection or the iOS callout.
     Elsewhere the text stays selectable, so tasks can be copied. */
  @media (pointer: coarse) {
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  &[data-loading="true"] {
    opacity: 0.5;
    pointer-events: none;
  }
  &[data-priority="low"] {
    background: ${theme.colors.task.lowPriority.background};
    box-shadow: 0 2px 3px rgba(0, 0, 0, 0.2);
  }
  &:focus-visible {
    box-shadow: 0 0 0 2px ${theme.colors.general.blue};
  }
`;

export const Title = styled.span`
  flex: 1;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  margin: 1rem 1rem 1rem 0;
`;
