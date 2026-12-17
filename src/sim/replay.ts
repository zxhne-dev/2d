import { step, type World, type Command, type SoundEvent } from './step.ts'

// The compiled level is shared. Only mutable simulation state is copied.
export function copyWorld(world:World):World {
  const {level,...state}=world
  return {level,...structuredClone(state)}
}

export class Replay {
  private start:World
  private commands:Command[]=[]
  constructor(world:World) {this.start=copyWorld(world)}
  get length() {return this.commands.length}
  record(command:Command) {
    if (command.tick!==this.start.tick+this.length) throw new Error('Non-contiguous replay')
    this.commands.push(structuredClone(command))
  }
  seek(count=this.length,emit?:(event:SoundEvent)=>void) {
    if (!Number.isInteger(count)||count<0||count>this.length) throw new RangeError('Invalid replay position')
    const world=copyWorld(this.start)
    for (let i=0;i<count;i++) {
      const events=step(world,this.commands[i])
      if (emit) events.forEach(emit)
    }
    return world
  }
  export() {return structuredClone({level:this.start.level.id,tick:this.start.tick,commands:this.commands})}
}
