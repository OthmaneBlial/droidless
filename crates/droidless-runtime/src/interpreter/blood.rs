//! Adapter for blood/src/vm.blood. Frame ownership, handle lookup, GC and
//! framework dispatch stay with the runtime across both execution engines.
use super::{Flow, Runtime, Word};
use anyhow::{Context, Result, bail, ensure};

#[derive(Default)]
#[repr(C)]
struct Exchange {
    pc: u32,
    at: u32,
    steps: u32,
    index: u32,
    dest: u32,
    count: u32,
    words: [u64; 5],
}

unsafe extern "C" {
    fn dex_run(
        code: *const u16,
        len: usize,
        regs: *mut u64,
        n: usize,
        x: &mut Exchange,
        quantum: u32,
    ) -> i32;
    fn blood_last_trap_code() -> i32;
}

fn pack(word: Word) -> u64 {
    match word {
        Word::Bits(n) => u64::from(n),
        Word::Ref(handle) => (1 << 32) | handle as u64,
    }
}

fn unpack(word: u64) -> Result<Word> {
    match word >> 32 {
        0 => Ok(Word::Bits(word as u32)),
        1 if word as u32 != 0 => Ok(Word::Ref(word as u32 as usize)),
        _ => bail!("invalid Blood word tag"),
    }
}

impl Runtime {
    pub(super) fn blood_step(&mut self, f: usize) -> Result<Flow> {
        let frame = &mut self.frames[f];
        let dex = &self.apk.dex[frame.dex];
        let code = &frame.code.instructions;
        let mut registers = [0; 16];
        let regs = registers
            .get_mut(..frame.registers.len())
            .context("Blood supports at most 16 registers per frame")?;
        for (out, word) in regs.iter_mut().zip(&frame.registers) {
            *out = pack(*word);
        }
        let mut x = Exchange {
            pc: frame.pc.try_into()?,
            count: frame.result.len().try_into()?,
            ..Default::default()
        };
        ensure!(x.count <= 2, "invalid invoke result width");
        for (out, word) in x.words.iter_mut().zip(frame.result.drain(..)) {
            *out = pack(word);
        }
        // SAFETY: disjoint, aligned slices live for the synchronous call. One
        // instruction preserves the runtime's tracing, budget and suspension points.
        let (event, trap) = unsafe {
            let event = dex_run(
                code.as_ptr(),
                code.len(),
                regs.as_mut_ptr(),
                regs.len(),
                &mut x,
                1,
            );
            (event, blood_last_trap_code())
        };
        ensure!(trap == 0, "Blood VM trap {trap}");
        for (out, word) in frame.registers.iter_mut().zip(regs) {
            *out = unpack(*word)?;
        }
        let index = x.index as usize;
        let resume = x.pc as usize;
        let words = || {
            x.words
                .get(..x.count as usize)
                .context("invalid Blood argument count")?
                .iter()
                .copied()
                .map(unpack)
                .collect::<Result<Vec<_>>>()
        };
        match event {
            1 => {}
            2 => return Ok(Flow::Return(words()?)),
            3 => {
                let text = dex
                    .strings
                    .get(index)
                    .context("invalid const-string index")?
                    .clone();
                let string = self.intern(text)?;
                self.put(f, x.dest as usize, &[string])?;
            }
            4 => {
                let ty = dex.types.get(index).context("invalid cast type")?;
                let object = unpack(x.words[0])?;
                ensure!(
                    object == Word::ZERO || self.is_a(&self.heap.get(object)?.class, ty),
                    "Blood check-cast failed for {ty}"
                );
            }
            5 | 6 => {
                let field = self
                    .resolve_field(dex.fields.get(index).context("invalid field index")?, false)?;
                let receiver = unpack(x.words[0])?;
                let obj = self.heap.get(receiver)?;
                ensure!(
                    self.is_a(&obj.class, &field.class),
                    "invalid receiver for {}",
                    field.key()
                );
                ensure!(
                    !matches!(field.ty.as_str(), "J" | "D"),
                    "unsupported Blood wide field {}",
                    field.key()
                );
                if event == 5 {
                    let value = obj
                        .fields
                        .get(&field.key())
                        .and_then(|v| v.first())
                        .copied()
                        .unwrap_or(Word::ZERO);
                    self.put(f, x.dest as usize, &[value])?;
                } else {
                    self.heap
                        .get_mut(receiver)?
                        .fields
                        .insert(field.key(), vec![unpack(x.words[1])?]);
                }
            }
            7 | 8 => {
                let method = dex
                    .methods
                    .get(index)
                    .context("invalid invoke method index")?
                    .clone();
                return self.invoke_from_dex(f, method, words()?, event == 8, resume);
            }
            -1 => bail!(
                "unsupported Blood DEX opcode 0x{:02x}",
                self.unit(f, 0)? & 255
            ),
            -2 => bail!("truncated Blood DEX instruction"),
            -3 => bail!("Blood DEX register out of bounds"),
            -4 => bail!("Blood DEX word type mismatch"),
            -5 => bail!("invalid Blood invoke arguments"),
            -6 => bail!("Blood move-result width mismatch"),
            -7 => bail!("Blood branch out of bounds"),
            _ => bail!("invalid Blood VM event {event}"),
        }
        Ok(Flow::Jump(resume))
    }
}
