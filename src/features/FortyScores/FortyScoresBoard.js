// src/features/FortyScores/FortyScoresBoard.js
// Thin container for 40 Fun (四十分).
// Game logic lives in useFortyFunController; visual layouts live in layouts/.
import React from 'react';
import useFortyFunController from './useFortyFunController';
import PortraitLayout from './layouts/PortraitLayout';
import LandscapeLayout from './layouts/LandscapeLayout';
import FortyModals from './components/FortyModals';

export default function FortyScoresBoard(props) {
  const { vm, actions, ui } = useFortyFunController(props);
  const Layout = vm.layoutMode === 'landscape' ? LandscapeLayout : PortraitLayout;

  return (
    <>
      <Layout vm={vm} actions={actions} />
      <FortyModals vm={vm} actions={actions} ui={ui} />
    </>
  );
}
