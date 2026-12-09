import React,{useEffect,useRef} from 'react';
import {LandData} from './generated/land-data.js';
import {mountMarketLive} from './market-live-core.js';
export function MarketLive(){const root=useRef(null);useEffect(()=>mountMarketLive(root.current,LandData),[]);return <div ref={root}/>;}
