import { ColorManagement, FloatType, RGBAFormat } from 'three';
import { RedIntegerFormat, StorageTexture, UnsignedIntType } from 'three/webgpu';
import { ZeroOutKernel } from './compute/ZeroOutKernel.js';

export class PathTracerBackend {

	constructor( renderer ) {

		this.renderer = renderer;
		this.camera = null;
		this.samples = 0;
		this.bounces = 7;
		this.lowResMode = false;
		this.denoiseAovsEnabled = false;

		this._renderTask = null;

		this.outputTarget = new StorageTexture( 1, 1, );
		this.outputTarget.format = RGBAFormat;
		this.outputTarget.type = FloatType;
		this.outputTarget.colorSpace = ColorManagement.workingColorSpace;
		this.outputTarget.name = 'Output #0';
		this.outputTarget.generateMipmaps = false;

		this.prevOutputTarget = new StorageTexture( 1, 1, );
		this.prevOutputTarget.format = RGBAFormat;
		this.prevOutputTarget.type = FloatType;
		this.prevOutputTarget.colorSpace = ColorManagement.workingColorSpace;
		this.prevOutputTarget.name = 'Output #1';
		this.prevOutputTarget.generateMipmaps = false;

		this.sampleCountTarget = new StorageTexture( 1, 1, );
		this.sampleCountTarget.format = RedIntegerFormat;
		this.sampleCountTarget.type = UnsignedIntType;
		this.sampleCountTarget.name = 'Sample Count';
		this.sampleCountTarget.generateMipmaps = false;

		this.albedoTarget = this._createFloatStorageTexture( 'Denoise Albedo' );
		this.normalTarget = this._createFloatStorageTexture( 'Denoise Normal' );

		this.sampleCountClearKernel = new ZeroOutKernel().setWorkgroupSize( 8, 8, 1 );
		this.outputTargetClearKernel = new ZeroOutKernel().setWorkgroupSize( 8, 8, 1 );

	}

	_createFloatStorageTexture( name ) {

		const texture = new StorageTexture( 1, 1 );
		texture.format = RGBAFormat;
		texture.type = FloatType;
		texture.colorSpace = ColorManagement.workingColorSpace;
		texture.name = name;
		texture.generateMipmaps = false;
		return texture;

	}

	setCamera( camera ) {

		this.camera = camera;
		this.reset();

	}

	setBVHData( data ) {

	}

	setTextures( textures ) {

	}

	setMaterial( material ) {

	}

	setEnvironment(
		envMap,
		envMapIntensity,
		envMapRotation,

		background,
		backgroundIntensity,
		backgroundRotation,
		backgroundBlurriness,
	) {

	}

	setSize( w, h ) {

		w = Math.ceil( w );
		h = Math.ceil( h );

		const { width, height } = this.outputTarget;
		if ( width === w && height === h ) {

			return false;

		}

		this.outputTarget.dispose();
		this.prevOutputTarget.dispose();
		this.sampleCountTarget.dispose();
		this.albedoTarget.dispose();
		this.normalTarget.dispose();

		this.outputTarget = this.outputTarget.clone();
		this.prevOutputTarget = this.outputTarget.clone();
		this.sampleCountTarget = this.sampleCountTarget.clone();
		this.albedoTarget = this.albedoTarget.clone();
		this.normalTarget = this.normalTarget.clone();

		this.outputTarget.setSize( w, h );
		this.prevOutputTarget.setSize( w, h );
		this.sampleCountTarget.setSize( w, h );
		if ( this.denoiseAovsEnabled ) {

			this.albedoTarget.setSize( w, h );
			this.normalTarget.setSize( w, h );

		}

		this.reset();
		return true;

	}

	setDenoiseAovsEnabled( enabled ) {

		enabled = Boolean( enabled );
		if ( this.denoiseAovsEnabled === enabled ) {

			return;

		}

		this.denoiseAovsEnabled = enabled;

		const { width, height } = this.outputTarget;
		this.albedoTarget.setSize( enabled ? width : 1, enabled ? height : 1 );
		this.normalTarget.setSize( enabled ? width : 1, enabled ? height : 1 );
		this.reset();

	}

	getSize( target ) {

		const { width, height } = this.outputTarget;
		target.x = width;
		target.y = height;

		return target;

	}

	update() {

		const { camera, renderer } = this;
		if ( ! camera || ! renderer.initialized ) {

			return;

		}

		if ( ! this._renderTask ) {

			this._renderTask = this.createRenderTask();

		}

		this._renderTask.next();

	}

	*createRenderTask() {

	}

	reset() {

		const {
			renderer,
			outputTargetClearKernel,
			sampleCountClearKernel,

			outputTarget,
			prevOutputTarget,
			sampleCountTarget,
			albedoTarget,
			normalTarget,
		} = this;

		if ( ! renderer.initialized ) {

			return;

		}

		const { width, height } = outputTarget;
		const dispatchSize = outputTargetClearKernel.getDispatchSize( width, height );

		outputTargetClearKernel.target = outputTarget;
		renderer.compute( outputTargetClearKernel.kernel, dispatchSize );

		outputTargetClearKernel.target = prevOutputTarget;
		renderer.compute( outputTargetClearKernel.kernel, dispatchSize );

		sampleCountClearKernel.target = sampleCountTarget;
		renderer.compute( sampleCountClearKernel.kernel, dispatchSize );

		if ( this.denoiseAovsEnabled ) {

			outputTargetClearKernel.target = albedoTarget;
			renderer.compute( outputTargetClearKernel.kernel, dispatchSize );

			outputTargetClearKernel.target = normalTarget;
			renderer.compute( outputTargetClearKernel.kernel, dispatchSize );

		}

		this.samples = 0;
		this._renderTask = null;

	}

	dispose() {

		this.outputTarget.dispose();
		this.prevOutputTarget.dispose();
		this.sampleCountTarget.dispose();
		this.albedoTarget.dispose();
		this.normalTarget.dispose();

		this._renderTask = null;

	}

}
