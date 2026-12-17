/** Fixed-step scheduler. Input deadlines use the performance.now() time base. */
export class Clock {
  private last?: number
  private remainder=0
  dropped=0
  constructor(readonly dt=1/120, readonly limit=8) {
    if (!(dt>0 && Number.isFinite(dt) && Number.isInteger(limit) && limit>0))
      throw new RangeError('Invalid fixed step')
  }
  reset() {
    this.last=undefined
    this.remainder=0
  }
  advance(now:number, step:(deadline:number)=>void) {
    if (!Number.isFinite(now)) throw new RangeError('Invalid timestamp')
    const elapsed=Math.max(0,now-(this.last??now))/1000
    this.last=now
    this.remainder+=elapsed
    const available=Math.floor(this.remainder/this.dt+1e-9)
    const steps=Math.min(available,this.limit)
    this.dropped+=available-steps
    this.remainder=Math.max(0,this.remainder-available*this.dt)
    for (let i=steps-1;i>=0;i--) step(now-1000*(this.remainder+i*this.dt))
    return {steps,alpha:this.remainder/this.dt}
  }
}
