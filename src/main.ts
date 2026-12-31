import './styles/index.css';
import { initFind } from './ui/find';
import { initGate } from './ui/gate';
import { initHelp } from './ui/help';
import { initHistory } from './ui/history';
import { initLayout } from './ui/layout';
import { initOutputSettings } from './ui/output-settings';
import { initQuery } from './ui/query';
import { initResults } from './ui/results';
import { initSourcesView } from './ui/sources-view';

initLayout();
initQuery();
initOutputSettings();

// Views redraw in this order, so find comes after the text it searches.
initResults();
initSourcesView();
initFind();

initHistory();
initHelp();
initGate();
