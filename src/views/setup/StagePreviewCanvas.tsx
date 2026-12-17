/**
 * Copyright (c) 2026 anyplan. All rights reserved.
 * SPDX-License-Identifier: LicenseRef-Proprietary
 */
import LiveStageCanvas from '../../stage/LiveStageCanvas';

interface Props {
  /** Live 임베드용 — 헤더 없이 영역 채움 */
  compact?: boolean;
  /**
   * false면 rAF·getOutput 중단 (Setup 카테고리 비활성·창 숨김 등).
   * 기본 true. document.hidden이면 자동으로 멈춘다.
   */
  active?: boolean;
}

/** Setup / Live용 2D 무대. 실제 그리기는 LiveStageCanvas가 맡는다. */
export default function StagePreviewCanvas({
  compact,
  active = true,
}: Props) {
  return (
    <LiveStageCanvas
      compact={compact}
      active={active}
      showShortage={!compact}
    />
  );
}
