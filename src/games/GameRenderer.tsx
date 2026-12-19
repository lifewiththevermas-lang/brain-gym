import React from 'react';
import type { GameId, GameProps } from '../types/cognitive';
import { SequenceGridGame } from './SequenceGridGame';
import { NBackGame } from './NBackGame';
import { StroopGame } from './StroopGame';
import { FlankerGame } from './FlankerGame';
import { GoNoGoGame } from './GoNoGoGame';
import { SymbolPairGame } from './SymbolPairGame';
import { TrailMakingGame } from './TrailMakingGame';
import { RuleSwitcherGame } from './RuleSwitcherGame';
import { MentalRotationGame } from './MentalRotationGame';
import { PathfinderMazeGame } from './PathfinderMazeGame';

export function renderCognitiveGame(gameId: GameId, props: GameProps): React.ReactNode {
  switch (gameId) {
    case 'sequence-grid':
      return <SequenceGridGame {...props} />;
    case 'n-back':
      return <NBackGame {...props} />;
    case 'stroop':
      return <StroopGame {...props} />;
    case 'flanker':
      return <FlankerGame {...props} />;
    case 'go-no-go':
      return <GoNoGoGame {...props} />;
    case 'symbol-pair':
      return <SymbolPairGame {...props} />;
    case 'trail-making':
      return <TrailMakingGame {...props} />;
    case 'rule-switcher':
      return <RuleSwitcherGame {...props} />;
    case 'mental-rotation':
      return <MentalRotationGame {...props} />;
    case 'pathfinder-maze':
      return <PathfinderMazeGame {...props} />;
  }
}
